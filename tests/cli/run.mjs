// suji の CLI のテスト（設計書 §6）。dist/cli.js を別のプロセスで実行し、終了コード・出力・書いたファイルを確かめる。
// 使い方（先に npm run build）: node tests/cli/run.mjs
//
// - 例（examples/）を suji gen code / gen test で生成し直すと、コミット済みの生成物と同じになる
// - suji init で作ったプロジェクトが、そのまま validate / diagram / gen できる
// - 既存のテスト雛形の扱い（スキップ・--force・--dry-run の差分。§6.1）
// - コマンドの誤りは終了コード 2、--strict で入力の誤りがあれば 1（§4）
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const cli = path.join(repo, "dist/cli.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "suji-cli-"));

// stdin は TTY でない（確認のプロンプトが出せない環境として動く）
const suji = (cwd, ...args) => {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return { code: r.status, out: r.stdout, err: r.stderr, all: r.stdout + r.stderr };
};

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n  ${String(e.message).replaceAll("\n", "\n  ")}`); }
};
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };
const code = (r, want) => expect(r.code === want, `終了コード ${r.code}（期待 ${want}）\n${r.all}`);
const has = (r, text) => expect(r.all.includes(text), `出力に「${text}」がない\n${r.all}`);
const same = (a, b) => expect(fs.readFileSync(a, "utf8") === fs.readFileSync(b, "utf8"), `${b} が ${a} と違う`);
const copy = (from, to) => fs.cpSync(from, to, { recursive: true });
const vr = (f) => path.join(repo, "tests/validator/cases", f);

try {
  // ---- 例を suji で生成し直す ----
  const ex = path.join(tmp, "examples");
  copy(path.join(repo, "examples/template/scenarios"), path.join(ex, "template/scenarios"));
  copy(path.join(repo, "examples/template/sujigaki.config.yaml"), path.join(ex, "template/sujigaki.config.yaml"));
  copy(path.join(repo, "examples/template-java/sujigaki.config.yaml"), path.join(ex, "template-java/sujigaki.config.yaml"));
  const exampleFiles = (dir) => fs.readdirSync(path.join(repo, dir), { recursive: true }).filter((f) => /\.(ts|java)$/.test(f)).map((f) => path.join(dir, f));

  test("例（TS）: gen code / gen test の出力がコミット済みの生成物と同じ", () => {
    const cwd = path.join(ex, "template");
    code(suji(cwd, "gen", "code"), 0);
    code(suji(cwd, "gen", "test"), 0);
    for (const f of [...exampleFiles("examples/template/src/generated"), ...exampleFiles("examples/template/tests")])
      same(path.join(repo, f), path.join(tmp, f));
  });
  test("例（Java）: 設定の input（../template/scenarios/）から生成し、コミット済みの生成物と同じ", () => {
    const cwd = path.join(ex, "template-java");
    code(suji(cwd, "gen", "code"), 0);
    code(suji(cwd, "gen", "test"), 0);
    for (const f of [...exampleFiles("examples/template-java/build/generated-sources"), ...exampleFiles("examples/template-java/src/test")])
      same(path.join(repo, f), path.join(tmp, f));
  });
  test("例: -c で別のディレクトリの設定を指定できる（パスは設定ファイルから）", () => {
    const r = suji(tmp, "diagram", "-c", "examples/template/sujigaki.config.yaml");
    code(r, 0);
    has(r, "examples/template/build/sujigaki/diagrams/UC-001.md");
  });

  // ---- suji init ----
  const proj = path.join(tmp, "proj");
  fs.mkdirSync(proj);
  test("init: scenarios/・設定・Schema の割り当て・.gitignore を作る", () => {
    const r = suji(proj, "init", "-l", "typescript");
    code(r, 0);
    for (const f of ["scenarios/sujigaki.yaml", "scenarios/usecases/UC-001-template.yaml", "sujigaki.config.yaml", ".vscode/settings.json", ".gitignore"])
      expect(fs.existsSync(path.join(proj, f)), `${f} がない`);
    const settings = JSON.parse(fs.readFileSync(path.join(proj, ".vscode/settings.json"), "utf8"));
    expect(Object.keys(settings["yaml.schemas"]).some((k) => k.endsWith("usecase.schema.json")), "yaml.schemas がない");
    has({ all: fs.readFileSync(path.join(proj, ".gitignore"), "utf8") }, "/src/generated/");
  });
  test("init: 2 回目は何も上書きしない", () => {
    const r = suji(proj, "init", "-l", "typescript");
    code(r, 0);
    expect(!r.out.includes("create "), `作り直した\n${r.out}`);
    has(r, "skipped (exists) sujigaki.config.yaml");
  });
  test("init のあと: validate / diagram / gen code / gen test が通る", () => {
    has(suji(proj, "validate"), "入力の誤りなし");
    code(suji(proj, "diagram"), 0);
    code(suji(proj, "gen", "code"), 0);
    code(suji(proj, "gen", "test"), 0);
    for (const f of ["build/sujigaki/diagrams/UC-001.md", "src/generated/scenes/LaunchScenes.ts", "tests/LaunchScenes.test.ts"])
      expect(fs.existsSync(path.join(proj, f)), `${f} がない`);
  });
  test("init（Java）: 設定は Java の既定値", () => {
    const j = path.join(tmp, "proj-java");
    fs.mkdirSync(j);
    code(suji(j, "init", "-l", "java"), 0);
    has({ all: fs.readFileSync(path.join(j, "sujigaki.config.yaml"), "utf8") }, "out: src/test/java");
    code(suji(j, "gen", "test"), 0);
    expect(fs.existsSync(path.join(j, "src/test/java/com/example/app/LaunchScenesTest.java")), "Java のテスト雛形がない");
  });

  // ---- suji gen（まとめて）----
  test("gen: 入力チェック → 図 → Scenes 型 → テスト雛形をまとめて作る", () => {
    const g = path.join(tmp, "proj-gen");
    fs.mkdirSync(g);
    code(suji(g, "init", "-l", "typescript"), 0);
    const r = suji(g, "gen");
    code(r, 0);
    for (const h of ["== 入力チェック", "== 図", "== Scenes 型", "== テスト雛形", "図 2 / Scenes 型 2 / テスト雛形 2 / 入力の誤り 0 件"]) has(r, h);
    for (const f of ["build/sujigaki/diagrams/UC-001.md", "src/generated/scenes/LaunchScenes.ts", "tests/LaunchScenes.test.ts"])
      expect(fs.existsSync(path.join(g, f)), `${f} がない`);
    has(suji(g, "gen"), "テスト雛形 0（skipped 2）");
  });
  test("gen: 例から作ったものがコミット済みの生成物と同じ", () => {
    const cwd = path.join(ex, "template");
    code(suji(cwd, "gen", "--force", "--yes"), 0);
    for (const f of [...exampleFiles("examples/template/src/generated"), ...exampleFiles("examples/template/tests")])
      same(path.join(repo, f), path.join(tmp, f));
  });
  test("gen: 入力の誤りがあっても最後まで作る。--strict は 1", () => {
    const r = suji(tmp, "gen", vr("VR02-references.yaml"), "--dry-run");
    code(r, 0);
    has(r, "== テスト雛形");
    code(suji(tmp, "gen", vr("VR02-references.yaml"), "--dry-run", "--strict"), 1);
  });
  test("gen --dry-run: 何も書かない", () => {
    const d = path.join(tmp, "proj-dry");
    fs.mkdirSync(d);
    code(suji(d, "init", "-l", "typescript"), 0);
    const r = suji(d, "gen", "--dry-run");
    code(r, 0);
    has(r, "create tests/LaunchScenes.test.ts");
    expect(!fs.existsSync(path.join(d, "build")) && !fs.existsSync(path.join(d, "tests")), "書いた");
  });
  test("gen: 知らないサブコマンドはコマンドの誤り（入力のパスとは区別する）", () => {
    const r = suji(proj, "gen", "cdoe");
    code(r, 2);
    has(r, "gen | gen code | gen test");
  });

  // ---- 既存のテスト雛形（§6.1）----
  const testFile = path.join(proj, "tests/LaunchScenes.test.ts");
  test("gen test: 既存のテスト雛形はスキップする（Scenes 型は上書き）", () => {
    fs.writeFileSync(testFile, "// 手で書いた\n");
    const r = suji(proj, "gen", "test");
    code(r, 0);
    has(r, "skipped (exists) 2 件");
    expect(fs.readFileSync(testFile, "utf8") === "// 手で書いた\n", "上書きした");
    has(suji(proj, "gen", "code"), "wrote src/generated/scenes/LaunchScenes.ts");
  });
  test("gen test --dry-run: 新しい雛形との差分を出し、何も書かない", () => {
    const r = suji(proj, "gen", "test", "--dry-run");
    code(r, 0);
    has(r, "-// 手で書いた");
    has(r, '+describe("UC-001 アプリを起動する"');
    expect(fs.readFileSync(testFile, "utf8") === "// 手で書いた\n", "書いた");
  });
  test("gen test --force: 確認できない環境では止める（終了コード 2）", () => {
    const r = suji(proj, "gen", "test", "--force");
    code(r, 2);
    has(r, "--yes");
  });
  test("gen test --force --yes: 作り直す", () => {
    code(suji(proj, "gen", "test", "--force", "--yes"), 0);
    expect(fs.readFileSync(testFile, "utf8").includes("scenes<LaunchScenes>"), "作り直していない");
  });
  test("gen code --uc: その回だけ 1 ユースケースにする", () => {
    const r = suji(proj, "gen", "code", "--uc", "UC-001");
    code(r, 0);
    has(r, "LaunchScenes.ts");
    expect(!r.out.includes("OpenServiceListViewScenes"), "--uc 以外も作った");
  });

  // ---- 入力の誤り: 生成は止めない。--strict で 1 ----
  test("入力の誤り: validate は 0、--strict は 1", () => {
    code(suji(tmp, "validate", vr("VR02-references.yaml")), 0);
    code(suji(tmp, "validate", vr("VR02-references.yaml"), "--strict"), 1);
  });
  test("入力の誤り: diagram は止めずに書き、件数を出す", () => {
    const r = suji(tmp, "diagram", vr("VR02-references.yaml"));
    code(r, 0);
    has(r, "入力の誤り");
  });
  test("rules: R8: off で R8 の info を出さない", () => {
    expect(suji(tmp, "validate", vr("VR02-references.yaml")).out.includes("(R8)"), "R8 が出ていない（前提）");
    fs.writeFileSync(path.join(tmp, "r8.yaml"), "rules:\n  R8: off\n");
    expect(!suji(tmp, "validate", vr("VR02-references.yaml"), "-c", "r8.yaml").out.includes("(R8)"), "R8 が出た");
  });

  // ---- コマンドの誤り: 終了コード 2 ----
  const two = [
    ["知らないコマンド", ["foo"], "知らないコマンド"],
    ["知らないオプション", ["validate", "--bogus"], "知らないオプション"],
    ["値のないオプション", ["diagram", "--uc"], "値がない"],
    ["-o はない（出力先は設定ファイル）", ["diagram", "-o", "x"], "知らないオプション"],
    ["入力がない", ["validate", "nope/"], "ファイルが見つからない"],
    ["yaml の構文エラー", ["validate", path.join(repo, "tests/validator/input-errors/bad-yaml.yaml")], "yaml として読めない"],
    ["設定ファイルがない", ["validate", "-c", "nope.yaml"], "ファイルが見つからない"],
    ["--format の値", ["diagram", "--format", "svg"], "mermaid | plantuml"],
    ["-l の値", ["gen", "code", "-l", "kotlin"], "typescript | java"],
    ["gen のサブコマンド", ["gen", "stub"], "gen code | gen test"],
    ["まだないコマンド", ["gen", "docs"], "M5"],
  ];
  for (const [name, args, text] of two) test(`コマンドの誤り: ${name}`, () => { const r = suji(proj, ...args); code(r, 2); has(r, text); });
  test("コマンドの誤り: 設定の誤りは項目ごとに出す", () => {
    fs.writeFileSync(path.join(tmp, "bad.yaml"), "gen:\n  code:\n    lang: kotlin\n  tset: {}\n");
    const r = suji(tmp, "validate", "-c", "bad.yaml");
    code(r, 2);
    has(r, "gen.code.lang: kotlin は使えない");
    has(r, "gen.tset: 知らない項目");
  });
  test("コマンドの誤り: info でない規則は切り替えられない", () => {
    fs.writeFileSync(path.join(tmp, "r3.yaml"), "rules:\n  R3: off\n");
    const r = suji(tmp, "validate", "-c", "r3.yaml");
    code(r, 2);
    has(r, "rules.R3");
  });
  test("--help / --version", () => {
    has(suji(tmp, "--help"), "suji gen test");
    code(suji(tmp, "--version"), 0);
  });
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
