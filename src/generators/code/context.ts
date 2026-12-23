// yaml → 生成用のデータ（コンテキスト。設計書 §5.5）。Scenes 型（§5.2）とテスト雛形（§5.3）のルールはここで決め、
// テンプレートは書き出すだけにする。
import path from "node:path";
import { groupKeys, normalize, type GroupName } from "../../ir/keys.js";
import { modelOf, scenesName } from "../../ir/model.js";
import type { Flow, Project, Step, UseCase } from "../../ir/types.js";

export const CONTEXT_VERSION = "1";
export type Lang = "typescript" | "java";

export interface SceneItem { key: string; stepId: string; flowId: string; args: { name: string; type: string }[] }
export interface TestNode { name: string; its: string[]; children: TestNode[]; nth?: number; sameNameCount?: number }

export interface Context {
  version: string;
  source: string;
  uc: { id?: string; name?: string; controller?: string };
  scenes: {
    name: string;
    groups: Record<GroupName, SceneItem[]>;
    /** テストから参照できる名前（alternatives → goals の key） */
    tests: string[];
    entities: { id: string; label: string; type: string; from: string | null }[];
    imports: { from: string; types: string[] }[];
    /** TS: テスト雛形から Scenes 型を import するパス（拡張子なし）。scenesOut と testOut を渡したときだけ */
    importFromTest?: string;
  };
  testTree: TestNode;
  /** ルートの数 */
  routes: number;
}

export interface ContextOptions {
  lang?: Lang;
  /** 生成元として書くパス */
  source?: string;
  /** Entity の型の既定の import 元（gen.code.entities.from） */
  entitiesFrom?: string;
  /** TS: "./" で始まる import 元の基準（プロジェクトのルート） */
  projectRoot?: string;
  /** TS: Scenes 型のファイル（相対 import を決める） */
  scenesOut?: string;
  /** TS: テスト雛形のファイル（Scenes 型の import を決める） */
  testOut?: string;
  /** Java: パッケージ */
  pkg?: string;
}

/** TS: from のファイルから to のファイルを import するパス（拡張子なし、"./" か "../" で始まる） */
function relImport(from: string, to: string): string {
  const rel = path.relative(path.dirname(path.resolve(from)), path.resolve(to)).split(path.sep).join("/").replace(/\.tsx?$/, "");
  return rel.startsWith(".") ? rel : "./" + rel;
}

/** controller がない（R7）ユースケースは Scenes 型の名前を作れないので null */
export function buildContext(project: Project, uc: UseCase, opts: ContextOptions = {}): Context | null {
  const { lang = "typescript", source = uc.file, entitiesFrom, projectRoot = ".", scenesOut, testOut, pkg } = opts;
  const name = scenesName(uc);
  if (!name) return null;
  const m = modelOf(project, uc);
  const entityOf = (id: string) => { const e = m.elements.get(id); return e?.kind === "entity" ? e : undefined; };

  // ---- Scenes 型（§5.2）----
  const args = (s: Step) => (m.expanded(s) ?? [])
    .filter((id) => entityOf(id))
    .map((id) => { const e = entityOf(id)!; return { name: normalize(e.label), type: e.type ?? id }; });
  const keyed = groupKeys(m);
  const groups = {} as Record<GroupName, SceneItem[]>;
  for (const g of ["basics", "alternatives", "goals"] as GroupName[])
    groups[g] = keyed[g].map((x) => ({ key: x.key, stepId: x.step.id, flowId: x.flow.id, args: args(x.step) }));
  // goals が 1 つもないときは、基本フローの最後のステップを goals にも入れる（基本フロー自体の結末として 1 テストにする）
  const basicSteps = m.uc.flows[0]!.steps;
  const lastBasic = basicSteps.at(-1);
  if (!m.hasGoals && lastBasic) {
    const b = groups.basics[basicSteps.length - 1]!;
    groups.goals.push({ ...b, args: [...b.args] });
  }
  const keyOf = new Map<Step, string>();
  for (const g of ["basics", "alternatives", "goals"] as GroupName[]) for (const x of keyed[g]) if (!keyOf.has(x.step)) keyOf.set(x.step, x.key);

  // Entity と import（Entity の型は生成しない。アプリ側の型を import する）
  const usedIds: string[] = [];
  for (const f of uc.flows) for (const s of f.steps) for (const id of m.expanded(s) ?? []) if (entityOf(id) && !usedIds.includes(id)) usedIds.push(id);
  const entities = usedIds.map((id) => {
    const e = entityOf(id)!;
    return { id, label: e.label, type: e.type ?? id, from: e.from ?? entitiesFrom ?? null };
  });
  // TS: "./" "../" で始まる import 元はプロジェクトのルートからのパスとみなし、Scenes 型のファイルからの相対パスに直す
  const spec = (from: string) => {
    if (lang !== "typescript" || !/^\.\.?\//.test(from) || !scenesOut) return from;
    const rel = path.relative(path.dirname(path.resolve(scenesOut)), path.resolve(projectRoot, from)).split(path.sep).join("/");
    return rel.startsWith(".") ? rel : "./" + rel;
  };
  const imports: { from: string; types: string[] }[] = [];
  for (const e of entities) {
    if (!e.from) continue;   // import 元がどこにもない Entity は import しない（コンパイルエラーで気づける）
    if (lang === "java" && e.from === `${pkg}.scenes`) continue;
    const from = spec(e.from);
    let im = imports.find((x) => x.from === from);
    if (!im) imports.push((im = { from, types: [] }));
    if (!im.types.includes(e.type)) im.types.push(e.type);
  }

  // ---- ルート（§5.3）----
  // 分岐元がわからない分岐（R4）はどこからも入れないので、ルートを作らない
  const branchesAt = new Map<string, Flow[]>();
  for (const f of uc.flows.filter((f) => f.kind !== "basic")) {
    const src = m.branchSource(f);
    if (src) branchesAt.set(src, [...(branchesAt.get(src) ?? []), f]);
  }
  // a から b への線が図にあるか（どちらかの展開後の path で a の後ろに b がある）
  const linked = (a: Step, b: Step) => [m.expanded(a) ?? [], m.expanded(b) ?? []]
    .some((p) => p.some((id, i) => id === a.id && p.slice(i + 1).includes(b.id)));

  const routes: { conds: Flow[]; end: Step; endFlow: Flow }[] = [];
  const walk = (s: Step, conds: Flow[], used: Set<Flow>, depth: number): void => {
    if (depth > 200) return;
    const f = m.flowOfStep.get(s)!;
    const next = f.steps[f.steps.indexOf(s) + 1];
    const all = branchesAt.get(s.id) ?? [];
    // 分岐があれば、それぞれに進む（同じルートで同じ分岐は 1 回だけ）
    for (const b of all.filter((b) => !used.has(b) && b.steps.length)) walk(b.steps[0]!, [...conds, b], new Set([...used, b]), depth + 1);
    // 次のステップへは、分岐がないか、図に線があるときだけ進む
    if (next) { if (!all.length || linked(s, next)) walk(next, conds, used, depth + 1); return; }
    const back = f.rejoin ? m.stepById.get(f.rejoin) : undefined;
    if (back) { walk(back, conds, used, depth + 1); return; }
    if (all.length) return;                              // 最後のステップに分岐があれば、どれかに進む
    if (f.kind === "basic" && m.hasGoals) return;        // goals があるときは、基本フロー自体では終わらない
    routes.push({ conds, end: s, endFlow: f });
  };
  const first = basicSteps[0];
  if (first) walk(first, [], new Set(), 0);

  // describe の木（1 つの describe に it は 1 つ。同じ名前の describe は並べる）
  const root: TestNode = { name: `${uc.id} ${uc.name}`, its: [], children: [] };
  for (const r of routes) {
    let conds = r.conds;
    if (conds.at(-1) === r.endFlow) conds = conds.slice(0, -1);   // 最後の分岐の condition は it の名前に入る
    let node = root;
    conds.forEach((c, i) => {
      const cname = c.condition ?? "";
      const same = node.children.filter((x) => x.name === cname);
      let child = i === conds.length - 1 ? same.find((x) => !x.its.length) : same[0];
      if (!child) { child = { name: cname, its: [], children: [] }; node.children.push(child); }
      node = child;
    });
    const it = keyOf.get(r.end)!;
    if (!node.its.includes(it)) node.its.push(it);
  }
  // 同じ名前の describe が並ぶときの番号と数（Java のクラス名の連番用）
  const number = (n: TestNode) => {
    const count: Record<string, number> = {}, seen: Record<string, number> = {};
    for (const c of n.children) count[c.name] = (count[c.name] ?? 0) + 1;
    for (const c of n.children) { seen[c.name] = (seen[c.name] ?? 0) + 1; c.nth = seen[c.name]; c.sameNameCount = count[c.name]; number(c); }
  };
  number(root);

  return {
    version: CONTEXT_VERSION,
    source,
    uc: { id: uc.id, name: uc.name, controller: uc.controller },
    scenes: {
      name, groups, tests: [...groups.alternatives, ...groups.goals].map((x) => x.key), entities, imports,
      ...(lang === "typescript" && scenesOut && testOut ? { importFromTest: relImport(testOut, scenesOut) } : {}),
    },
    testTree: root,
    routes: routes.length,
  };
}
