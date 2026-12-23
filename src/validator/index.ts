// 入力チェック（設計書 §4）。チェックするのは「入力の誤り」だけ。つなぎ方・書き方の良し悪しは見ない。
// error があっても生成は止めない（呼び出し側が --strict のときだけ失敗にする）。
import { groupKeys } from "../ir/keys.js";
import { modelOf } from "../ir/model.js";
import type { Element, Flow, Project, UseCase } from "../ir/types.js";

export type Severity = "error" | "info";

export interface Diagnostic {
  rule: "R3" | "R4" | "R7" | "R8" | "R9" | "R13" | "R14";
  severity: Severity;
  /** どのユースケースか（UC の外の誤り・UC の ID がないときは undefined） */
  ucId?: string;
  file: string;
  /** UC の中の位置（例: basics / B2 / path[1]） */
  where: string;
  message: string;
}

/** 1 行で書く: `UC-001 / B2 / path[1]: ExampleData は定義されていない (R3)` */
export function formatDiagnostic(d: Diagnostic): string {
  const head = [d.ucId ?? d.file, d.where].filter(Boolean).join(" / ");
  return `${head}: ${d.message} (${d.rule})`;
}

const IDENT = /^[A-Za-z][A-Za-z0-9_]*$/;
const blank = (v: unknown) => v === undefined || v === null || v === "";

/** プロジェクト全体をチェックする。並びは UC の外 → UC ごと（UC の中は error → info） */
export function validate(project: Project): Diagnostic[] {
  const out: Diagnostic[] = [];
  out.push(...checkProject(project));
  for (const uc of project.usecases) out.push(...validateUseCase(project, uc));
  return out;
}

/** 1 つのユースケースの中の誤り（図の md の「Validator の結果」に出すもの） */
export function validateUseCase(project: Project, uc: UseCase): Diagnostic[] {
  const m = modelOf(project, uc);
  const errors: Diagnostic[] = [], infos: Diagnostic[] = [];
  const at = (rule: Diagnostic["rule"], where: string, message: string, severity: Severity = "error") =>
    (severity === "error" ? errors : infos).push({ rule, severity, ucId: uc.id, file: uc.file, where, message });
  const flowWhere = (f: Flow) => f.id || `（ID のない分岐）`;

  // R13: 必須項目（controller は R7 で見る）
  const raw = uc.raw;
  for (const k of ["id", "name", "actor"]) if (blank(raw[k])) at("R13", k, `${k} がない`);
  if (raw.basics === undefined) at("R13", "basics", "basics がない");
  const rawFlows: [string, unknown][] = [["basics", raw.basics], ...((["alternates", "goals"] as const).flatMap((g) =>
    (Array.isArray(raw[g]) ? (raw[g] as unknown[]) : []).map((f, i): [string, unknown] => [`${g}[${i}]`, f])))];
  for (const [name, rf] of rawFlows) {
    const isBranch = name !== "basics";
    const fo = (rf ?? {}) as Record<string, unknown>;
    const label = isBranch && !blank(fo.id) ? String(fo.id) : name;
    if (isBranch && blank(fo.id)) at("R13", name, "分岐の id がない");
    if (isBranch && fo.condition === undefined) at("R13", label, "condition がない");
    const steps = isBranch ? fo.steps : rf;
    (Array.isArray(steps) ? steps : []).forEach((s, i) => {
      const so = (s ?? {}) as Record<string, unknown>;
      const sl = blank(so.id) ? `steps[${i}]` : String(so.id);
      if (blank(so.id)) at("R13", `${label} / steps[${i}]`, "ステップの id がない");
      if (blank(so.text)) at("R13", `${label} / ${sl}`, "text がない");
    });
  }

  // R7: controller（重複はプロジェクト全体で見る）
  if (blank(uc.controller)) at("R7", "controller", "controller がない");
  else if (!IDENT.test(uc.controller!)) at("R7", "controller", `${uc.controller} は識別子として使えない（英字で始まり、英数字と _ だけ）`);

  // R14: UC の中のステップ ID・フロー ID（要素 ID とも重ならないこと）
  const seen = new Map<string, string>();
  const claim = (id: string, where: string) => {
    if (!id) return;
    const prev = seen.get(id);
    if (prev) at("R14", where, `${id} が重複している（${prev} と同じ）`);
    else if (m.elements.has(id)) at("R14", where, `${id} は要素 ID と同じ（path で区別できない）`);
    else seen.set(id, where);
  };
  for (const f of uc.flows) {
    if (f.kind !== "basic") claim(f.id, f.id);
    for (const s of f.steps) claim(s.id, `${flowWhere(f)} / ${s.id}`);
  }

  // R3: path の ID が要素か、同じ UC の control ステップか
  for (const f of uc.flows) for (const s of f.steps) {
    (s.path ?? []).forEach((id, i) => {
      if (m.elements.has(id) || m.stepById.get(id)?.control) return;
      const other = project.usecases.find((u) => u !== uc && u.elements.some((e) => e.id === id));
      const why = m.stepById.has(id) ? `${id} は control: true のステップではない`
        : other ? `${id} は ${other.id ?? other.file} のローカル要素なので使えない（2 つ以上の UC で使う要素はカタログへ移す）`
        : `${id} は定義されていない`;
      at("R3", `${flowWhere(f)} / ${s.id} / path[${i}]`, why);
    });
  }

  // R4: 分岐元・rejoin
  for (const f of uc.flows.filter((f) => f.kind !== "basic")) {
    const first = f.steps[0];
    if (first && !m.branchSource(f))
      at("R4", `${flowWhere(f)} / ${first.id} / path[0]`, "分岐元がわからない。最初のステップの path は分岐元（ほかのフローの control ステップ）から書く");
    if (f.rejoinWritten) at("R4", `${flowWhere(f)} / rejoin`, "goals には rejoin を書けない");
    if (f.rejoin && !m.stepById.has(f.rejoin)) at("R4", `${flowWhere(f)} / rejoin`, `${f.rejoin} は存在しないステップ`);
  }

  // R8: ステップのない分岐（テストを作らない）
  for (const f of uc.flows.filter((f) => f.kind !== "basic" && !f.steps.length))
    at("R8", flowWhere(f), "ステップがなく、Scenes の key・テストの名前を作れない（この分岐のテストは作らない）", "info");

  // R9: 同じグループで key が重複した（ステップ ID を付けて区別した）
  for (const [g, items] of Object.entries(groupKeys(m)))
    for (const x of items.filter((x) => x.deduped))
      at("R9", `${flowWhere(x.flow)} / ${x.step.id}`, `${g} の key が重複したので、ステップ ID を付けた（${x.key}）`, "info");

  return [...errors, ...infos];
}

// UC をまたぐもの: 要素 ID の重複（カタログ同士・カタログとローカル・ローカル同士）、UC の ID・controller の重複
function checkProject(project: Project): Diagnostic[] {
  const out: Diagnostic[] = [];
  const err = (rule: Diagnostic["rule"], file: string, where: string, message: string, ucId?: string) =>
    out.push({ rule, severity: "error", ucId, file, where, message });

  const elements = new Map<string, Element>();
  const all = [...project.catalog, ...project.usecases.flatMap((u) => u.elements)];
  for (const e of all) {
    const prev = elements.get(e.id);
    if (!prev) { elements.set(e.id, e); continue; }
    const prevAt = prev.scope === "catalog" ? `カタログ ${prev.file} ` : `${prev.scope} のローカル定義`;
    err("R14", e.file, `elements / ${e.id}`, `要素 ID ${e.id} が重複している（${prevAt}と同じ）`, e.scope === "catalog" ? undefined : e.scope);
  }

  const ids = new Map<string, UseCase>(), controllers = new Map<string, UseCase>();
  for (const uc of project.usecases) {
    if (uc.id) {
      const prev = ids.get(uc.id);
      if (prev) err("R14", uc.file, "id", `ユースケース ID ${uc.id} が重複している（${prev.file} と同じ）`, uc.id);
      else ids.set(uc.id, uc);
    }
    if (uc.controller) {
      const prev = controllers.get(uc.controller);
      if (prev) err("R7", uc.file, "controller", `controller ${uc.controller} が重複している（${prev.id ?? prev.file} と同じ）`, uc.id);
      else controllers.set(uc.controller, uc);
    }
  }
  return out;
}

