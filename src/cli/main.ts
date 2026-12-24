// suji の CLI（設計書 §6）。終了コード: 0 = 成功、1 = --strict で入力の誤りがある、2 = コマンドの誤り（§4）
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { loadConfig, type Config } from "../config.js";
import type { Lang } from "../generators/code/context.js";
import { InputError } from "../parser/index.js";
import { PACKAGE_ROOT } from "../paths.js";
import { parseArgs, type OptionSpec } from "./args.js";
import { apply, load, notices, plan, planDiagram, printDiagnostics, runDiagram, runValidate, summary, type Io, type Planned } from "./generate.js";
import { runInit } from "./init.js";

const HELP = `suji — ユースケースの筋書き（scenario.yaml）から図・Scenes 型・テスト雛形を作る
ふだんは suji gen だけでよい。1 つだけ実行したいときは個別のコマンドを使う。

使い方:
  suji init     [-l typescript|java]           scenarios/ の雛形・sujigaki.config.yaml・Schema の設定を作る
  suji gen      [入力] [-l 言語] [--uc ID] [--strict] [--force [--yes]] [--dry-run]
                                               まとめて: 入力チェック → 図 → Scenes 型 → テスト雛形
  suji validate [入力] [--strict]               入力チェック（--strict: 誤りがあれば終了コード 1）
  suji diagram  [入力] [--format mermaid|plantuml] [--uc ID]
                                               ロバストネス図（md）
  suji gen code [入力] [-l 言語] [--uc ID]
                                               Scenes 型（毎回上書き）
  suji gen test [入力] [-l 言語] [--uc ID] [--force [--yes]] [--dry-run]
                                               テスト雛形（既定: 既にあるファイルはスキップ）

共通:
  入力        ディレクトリ（sujigaki.yaml を探す）・ルートファイル・単一の yaml。省略すると設定の input（既定 scenarios/）
  -c, --config <file>   設定ファイル（既定: カレントディレクトリの sujigaki.config.yaml。なくても動く）
              出力先は設定ファイル（gen.*.out）で決める
  -h, --help / -v, --version

終了コード: 0 = 成功、1 = --strict で入力の誤りがある、2 = コマンドの誤り（オプション・ファイルなし・yaml の構文・設定の誤り）`;

const COMMON: OptionSpec = { values: { config: ["--config", "-c"] } };
const spec = (s: OptionSpec): OptionSpec => ({ values: { ...COMMON.values, ...s.values }, flags: { ...COMMON.flags, ...s.flags } });
const usage = (cmd: string) => `使い方: ${HELP.split("\n").find((l) => l.includes(`suji ${cmd} `))?.trim() ?? HELP}\n詳しくは suji --help`;

const LANGS: Lang[] = ["typescript", "java"];
function langOf(v: string | undefined): Lang | undefined {
  if (v === undefined) return undefined;
  const l = ({ ts: "typescript", typescript: "typescript", java: "java" } as Record<string, Lang>)[v];
  if (!l) throw new InputError(`-l は ${LANGS.join(" | ")}（${v}）`);
  return l;
}

function oneInput(positionals: string[], cmd: string): string | undefined {
  if (positionals.length > 1) throw new InputError(`入力は 1 つだけ（${positionals.join(" ")}）\n${usage(cmd)}`);
  return positionals[0];
}

/** --force: 手で書き足したテスト雛形が消えるので、対象を見せて確かめる（--yes で省略。§6.1）。やめたら false */
async function confirmOverwrite(io: Io, planned: Planned[], { dryRun = false, yes = false }): Promise<boolean> {
  const overwrite = planned.filter((p) => p.kind === "test" && p.action === "overwrite");
  if (dryRun || !overwrite.length || yes) return true;
  io.err(`次のテスト雛形を作り直す（手で書き足した内容は消える）:\n${overwrite.map((p) => `  ${io.rel(p.file)}`).join("\n")}`);
  if (!process.stdin.isTTY) throw new InputError("確認できない環境なので止めた。作り直すなら --yes を付ける");
  if (await confirm("作り直す？ [y/N]: ")) return true;
  io.err("やめた（何も書いていない）");
  return false;
}

/** gen test / gen のオプション */
const genFlags = { force: ["--force"], skip: ["--skip-existing"], dryRun: ["--dry-run"], yes: ["--yes", "-y"] };

async function confirm(question: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
  try { return /^y(es)?$/i.test((await rl.question(question)).trim()); } finally { rl.close(); }
}

export async function main(argv: string[], io: Io): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") { io.out(HELP); return 0; }
  if (cmd === "-v" || cmd === "--version") {
    io.out(JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf8")).version);
    return 0;
  }
  if (rest.includes("-h") || rest.includes("--help")) { io.out(HELP); return 0; }

  switch (cmd) {
    case "init": {
      const a = parseArgs(rest, { values: { lang: ["--lang", "-l"] } }, usage("init"));
      if (a.positionals.length) throw new InputError(`init は引数を取らない（${a.positionals.join(" ")}）\n${usage("init")}`);
      let lang = langOf(a.values.lang);
      if (!lang && process.stdin.isTTY) {
        const rl = readline.createInterface({ input: process.stdin, output: process.stderr });
        try { lang = langOf((await rl.question("言語は？ typescript | java [typescript]: ")).trim() || "typescript"); } finally { rl.close(); }
      }
      return runInit(process.cwd(), lang ?? "typescript", io);
    }
    case "validate": {
      const a = parseArgs(rest, spec({ flags: { strict: ["--strict"] } }), usage("validate"));
      const config = loadConfig(a.values.config, { input: oneInput(a.positionals, "validate") });
      return runValidate(config, io, { strict: a.flags.has("strict") });
    }
    case "diagram": {
      const a = parseArgs(rest, spec({ values: { format: ["--format"], uc: ["--uc"] } }), usage("diagram"));
      const config = loadConfig(a.values.config, { input: oneInput(a.positionals, "diagram") });
      if (a.values.format) {
        if (a.values.format !== "mermaid" && a.values.format !== "plantuml") throw new InputError(`--format は mermaid | plantuml（${a.values.format}）`);
        config.diagramFormat = a.values.format;
      }
      return runDiagram(config, io, { ucId: a.values.uc });
    }
    case "gen": {
      const [sub, ...r] = rest;
      if (sub === "docs") throw new InputError("suji gen docs はまだない（M5 で対応）");
      // サブコマンドがなければ（オプションか、入力のパスが続くとき）まとめて実行する
      if (sub === undefined || sub.startsWith("-") || fs.existsSync(sub)) return genAll(rest, io);
      if (sub !== "code" && sub !== "test") throw new InputError(`suji gen | gen code | gen test（${sub}）\n${HELP}`);
      const kind = sub === "code" ? "scenes" : "test";
      const a = parseArgs(r, spec({
        values: { lang: ["--lang", "-l"], uc: ["--uc"] },
        flags: sub === "test" ? genFlags : { dryRun: ["--dry-run"] },
      }), usage(`gen ${sub}`));
      if (a.flags.has("force") && a.flags.has("skip")) throw new InputError("--force と --skip-existing は一緒に使えない");
      const config: Config = loadConfig(a.values.config, { input: oneInput(a.positionals, `gen ${sub}`), lang: langOf(a.values.lang) });
      const existing = a.flags.has("force") ? "force" : a.flags.has("skip") ? "skip" : undefined;
      const dryRun = a.flags.has("dryRun");
      notices(config, io, kind);
      const { planned, loaded } = plan(config, io, kind, { ucId: a.values.uc, existing });
      if (!(await confirmOverwrite(io, planned, { dryRun, yes: a.flags.has("yes") }))) return 0;
      apply(io, planned, { dryRun });
      summary(io, loaded.diagnostics);
      return 0;
    }
    case "templates":
      throw new InputError("suji templates はまだない（M5 で対応）");
    default:
      throw new InputError(`知らないコマンド: ${cmd}\n\n${HELP}`);
  }
}

/**
 * suji gen: 入力チェック → 図 → Scenes 型 → テスト雛形をまとめて。
 * 入力と設定は 1 回だけ読み、書き出すファイルを全部決めてから書く（コマンドの誤りなら何も書かない）。
 * 入力の誤りがあっても最後まで生成し、--strict なら終了コード 1。
 */
async function genAll(argv: string[], io: Io): Promise<number> {
  const a = parseArgs(argv, spec({
    values: { lang: ["--lang", "-l"], uc: ["--uc"] },
    flags: { ...genFlags, strict: ["--strict"] },
  }), usage("gen     "));
  if (a.flags.has("force") && a.flags.has("skip")) throw new InputError("--force と --skip-existing は一緒に使えない");
  const config = loadConfig(a.values.config, { input: oneInput(a.positionals, "gen     "), lang: langOf(a.values.lang) });
  const existing = a.flags.has("force") ? "force" : a.flags.has("skip") ? "skip" : undefined;
  const dryRun = a.flags.has("dryRun");
  const opts = { ucId: a.values.uc, existing } as const;

  const loaded = load(config, opts.ucId);
  const diagrams = planDiagram(config, io, loaded);
  const scenes = plan(config, io, "scenes", opts, loaded).planned;
  const tests = plan(config, io, "test", { ...opts, quiet: true }, loaded).planned;
  if (!(await confirmOverwrite(io, tests, { dryRun, yes: a.flags.has("yes") }))) return 0;

  io.out("== 入力チェック");
  const errors = printDiagnostics(io, loaded);
  io.out("\n== 図");
  apply(io, diagrams, { dryRun, note: false });
  io.out("\n== Scenes 型");
  notices(config, io, "scenes");
  apply(io, scenes, { dryRun, note: false });
  io.out("\n== テスト雛形");
  notices(config, io, "test");
  apply(io, tests, { dryRun, note: false });

  const written = (ps: Planned[]) => ps.filter((p) => p.action !== "skip").length;
  const skipped = tests.length - written(tests);
  io.out(`\n${dryRun ? "（--dry-run。何も書いていない）" : ""}図 ${written(diagrams)} / Scenes 型 ${written(scenes)} / テスト雛形 ${written(tests)}${skipped ? `（skipped ${skipped}）` : ""} / 入力の誤り ${errors} 件`);
  return a.flags.has("strict") && errors ? 1 : 0;
}

export function defaultIo(): Io {
  return {
    out: (s) => console.log(s),
    err: (s) => console.error(s),
    rel: (p) => { const r = path.relative(process.cwd(), p); return r && !r.startsWith("..") ? r.split(path.sep).join("/") : p; },
  };
}

export async function run(argv: string[]): Promise<number> {
  const io = defaultIo();
  try {
    return await main(argv, io);
  } catch (e) {
    if (e instanceof InputError) { io.err(e.message); return 2; }
    throw e;
  }
}
