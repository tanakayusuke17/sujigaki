// validate / diagram / gen code / gen test / gen（まとめて）の中身。CLI（main.ts）から呼ぶ。設計書 §4・§5・§6
import fs from "node:fs";
import path from "node:path";
import type { Config } from "../config.js";
import { buildContext } from "../generators/code/context.js";
import { overriddenTemplates, render } from "../generators/code/render.js";
import { renderDiagramMarkdown } from "../generators/diagram/index.js";
import { scenesName } from "../ir/model.js";
import type { Project, UseCase } from "../ir/types.js";
import { InputError, loadInput } from "../parser/index.js";
import { formatDiagnostic, validate, type Diagnostic } from "../validator/index.js";
import { unifiedDiff } from "./diff.js";

export interface Io {
  out: (s: string) => void;
  err: (s: string) => void;
  /** カレントディレクトリからの表示用パス */
  rel: (p: string) => string;
}

export interface Loaded { project: Project; diagnostics: Diagnostic[]; usecases: UseCase[] }

/** 入力を読み、チェックする（rules で off にした info は除く）。ucId を指定したらその UC だけ */
export function load(config: Config, ucId?: string): Loaded {
  const project = loadInput(config.input);
  const diagnostics = validate(project).filter((d) => !(d.severity === "info" && config.rulesOff.has(d.rule)));
  const usecases = ucId ? project.usecases.filter((u) => u.id === ucId) : project.usecases;
  if (ucId && !usecases.length) throw new InputError(`${ucId} というユースケースがない（${project.usecases.map((u) => u.id).join(", ")}）`);
  return { project, diagnostics, usecases };
}

/** 生成元として書くパス: scenarios/ の親からの相対（scenarios/usecases/UC-001-xxx.yaml） */
export function sourceOf(input: string, file: string): string {
  const abs = path.resolve(input);
  const base = fs.statSync(abs).isDirectory() ? path.dirname(abs) : path.dirname(path.dirname(abs));
  return path.relative(base, path.resolve(file)).split(path.sep).join("/");
}

const diagOf = (l: Loaded, uc: UseCase) => l.diagnostics.filter((d) => d.file === uc.file);

/** 入力の誤りの件数を 1 行で（生成は止めない。§4） */
function summary(io: Io, ds: Diagnostic[]): void {
  const errors = ds.filter((d) => d.severity === "error").length;
  if (errors) io.err(`入力の誤り ${errors} 件（生成は続けた。詳しくは suji validate）`);
}

// ---- suji validate ----
/** 入力の誤りを全部出し、error の件数を返す */
export function printDiagnostics(io: Io, l: Loaded): number {
  for (const d of l.diagnostics) io.out(`${d.severity}: ${formatDiagnostic(d)}`);
  const errors = l.diagnostics.filter((d) => d.severity === "error").length;
  io.out(errors ? `error ${errors} 件` : "入力の誤りなし");
  return errors;
}

export function runValidate(config: Config, io: Io, { strict = false } = {}): number {
  const errors = printDiagnostics(io, load(config));
  return strict && errors ? 1 : 0;
}

// ---- suji diagram ----
/** 図の md を計画する（毎回上書き） */
export function planDiagram(config: Config, io: Io, l: Loaded): Planned[] {
  return l.usecases.map((uc) => {
    if (!uc.id) throw new InputError(`${io.rel(uc.file)}: id がないので図のファイル名を決められない（R13）`);
    const content = renderDiagramMarkdown(l.project, uc, { format: config.diagramFormat, source: sourceOf(config.input, uc.file), diagnostics: diagOf(l, uc) });
    const file = path.join(config.out.diagram, `${uc.id}.md`);
    return { kind: "diagram" as const, file, content, action: fs.existsSync(file) ? "overwrite" as const : "create" as const };
  });
}

export function runDiagram(config: Config, io: Io, { ucId }: { ucId?: string } = {}): number {
  const l = load(config, ucId);
  apply(io, planDiagram(config, io, l));
  summary(io, l.diagnostics);
  return 0;
}

// ---- suji gen code / gen test ----
export interface GenOptions {
  ucId?: string;
  /** 雛形層の既存ファイル: skip（既定）| force（§6.1） */
  existing?: "skip" | "force";
  dryRun?: boolean;
  /** controller のない UC をスキップしたことを知らせない（suji gen で 2 回目の計画のとき） */
  quiet?: boolean;
}

export interface Planned { kind: "diagram" | "scenes" | "test"; file: string; content: string; action: "create" | "overwrite" | "skip" }

/** 出力するファイルを決める（出力先の中のフォルダ分け: TS は scenes/、Java はパッケージのディレクトリ） */
export function outputFiles(config: Config, name: string): { scenes: string; test: string } {
  if (config.lang === "java") {
    const dir = config.pkg.replaceAll(".", "/");
    return { scenes: path.join(config.out.generated, dir, "scenes", `${name}.java`), test: path.join(config.out.test, dir, `${name}Test.java`) };
  }
  return { scenes: path.join(config.out.generated, "scenes", `${name}.ts`), test: path.join(config.out.test, `${name}.test.ts`) };
}

/** kind のファイルを計画する。Scenes 型（毎回上書き層）は常に上書き、テスト雛形（雛形層）は既存ならスキップか作り直し */
export function plan(config: Config, io: Io, kind: "scenes" | "test", opts: GenOptions, loaded?: Loaded): { planned: Planned[]; loaded: Loaded } {
  if (config.templatesExtends) throw new InputError(`${io.rel(config.file!)}: templates.extends はまだ使えない（M5 で対応。いまは .sujigaki/templates/ に置く）`);
  const l = loaded ?? load(config, opts.ucId);
  const existing = opts.existing ?? config.existing;
  const planned: Planned[] = [];
  for (const uc of l.usecases) {
    const name = scenesName(uc);
    if (!name) { if (!opts.quiet) io.err(`skip ${uc.id ?? io.rel(uc.file)}: controller がないので Scenes 型を作れない（R7）`); continue; }
    const files = outputFiles(config, name);
    const ctx = buildContext(l.project, uc, {
      lang: config.lang, source: sourceOf(config.input, uc.file), entitiesFrom: config.entitiesFrom, projectRoot: config.root,
      scenesOut: files.scenes, testOut: files.test, pkg: config.pkg,
    })!;
    const content = render(ctx, { lang: config.lang, pkg: config.pkg, projectTemplates: config.projectTemplates })[kind];
    const file = files[kind];
    const exists = fs.existsSync(file);
    const action = !exists ? "create" : kind === "scenes" || existing === "force" ? "overwrite" : "skip";
    planned.push({ kind, file, content, action });
  }
  return { planned, loaded: l };
}

/** 計画どおりに書く（dry-run なら一覧だけ） */
export function apply(io: Io, planned: Planned[], { dryRun = false, note = true } = {}): void {
  const label = { create: "create", overwrite: "overwrite", skip: "skipped (exists)" } as const;
  for (const p of planned) {
    if (dryRun) {
      // 既存のテスト雛形が新しい雛形と違えば、差分を見せる（増えたルートを手で足すため。§5.3）
      const old = p.action === "skip" ? fs.readFileSync(p.file, "utf8") : null;
      if (old === null || old === p.content) { io.out(`${label[p.action]} ${io.rel(p.file)}${old !== null ? "（新しい雛形と同じ）" : ""}`); continue; }
      io.out(`${label[p.action]} ${io.rel(p.file)}（新しい雛形との差分: - いまのファイル / + 新しい雛形）`);
      io.out(unifiedDiff(old, p.content, io.rel(p.file), "（新しい雛形）"));
      continue;
    }
    if (p.action === "skip") continue;
    write(p.file, p.content);
    io.out(`wrote ${io.rel(p.file)}`);
  }
  const skipped = planned.filter((p) => p.action === "skip");
  if (!dryRun && skipped.length) {
    io.out(`skipped (exists) ${skipped.length} 件: ${skipped.map((p) => io.rel(p.file)).join(", ")}`);
    io.out("  作り直すなら --force、増えたルートを確かめるなら --dry-run で差分を見る");
  }
  if (dryRun && note) io.out("（--dry-run: 何も書いていない）");
}

/** gen の前に知らせること（差し替えたテンプレート・まだない機能） */
export function notices(config: Config, io: Io, kind: "scenes" | "test"): void {
  for (const t of overriddenTemplates(config.lang, config.projectTemplates)) {
    if (t.kind !== kind) continue;
    if (kind === "scenes") io.err(`warning: Scenes 型のテンプレートを差し替えている（${io.rel(t.file)}）。互換性は保証しない`);
    else io.err(`テスト雛形のテンプレート: ${io.rel(t.file)}`);
  }
  if (kind === "scenes" && config.stubs) io.err("gen.code.stubs: 実装スタブはまだ生成しない（M5 で対応）");
}

export { summary };

function write(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
