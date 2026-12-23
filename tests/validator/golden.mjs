// Validator（設計書 §4）と Parser（§3・§6）のゴールデンテスト。suji 本体（dist/）を使う。
// 使い方（先に npm run build）:
//   node golden.mjs            … cases/ の入力を読んでチェックし、expected/<ケース>.txt と比べる（違えば exit 1）
//   node golden.mjs --update   … expected/ を書き直す（ルールを変えると決めたときだけ。差分を確認する）
// 1 ケース = 単一ファイル（§3.1 の形式）か、ルートファイル（sujigaki.yaml）のあるフォルダ。
// あわせて、コマンドの誤り（ファイルがない・yaml の構文エラー）で InputError になること、
// examples/template に入力の誤りがないことも確かめる。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatDiagnostic, InputError, loadInput, validate } from "../../dist/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
process.chdir(repo);   // メッセージのパスをリポジトリからの相対にする
const rel = (f) => path.relative(repo, f).split(path.sep).join("/");
const update = process.argv[2] === "--update";

let failed = 0, passed = 0;
const compare = (name, file, actual) => {
  if (update) { fs.writeFileSync(file, actual); console.log(`updated ${name}`); return; }
  const expected = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (expected === actual) { passed++; console.log(`ok   ${name}`); return; }
  failed++;
  console.log(`FAIL ${name}\n--- expected\n${expected ?? "（なし。--update で作る）\n"}--- actual\n${actual}`);
};
const lines = (ds) => ds.map((d) => `${d.severity}: ${formatDiagnostic({ ...d, file: rel(d.file) })}`).join("\n") + (ds.length ? "\n" : "（入力の誤りなし）\n");

// ---- 入力の誤り（Validator）----
for (const entry of fs.readdirSync(path.join(here, "cases")).sort()) {
  const name = entry.replace(/\.ya?ml$/, "");
  const project = loadInput(rel(path.join(here, "cases", entry)));
  compare(name, path.join(here, "expected", `${name}.txt`), lines(validate(project)));
}

// ---- コマンドの誤り（Parser が InputError を投げる）----
const inputErrors = [];
for (const input of ["tests/validator/input-errors/bad-yaml.yaml", "tests/validator/input-errors/missing-ref", "tests/validator/input-errors/no-such-file.yaml", "tests/validator/input-errors"]) {
  try {
    loadInput(input);
    inputErrors.push(`${input}: （InputError にならなかった）`);
  } catch (e) {
    inputErrors.push(e instanceof InputError ? e.message : `${input}: InputError でない例外: ${e}`);
  }
}
compare("input-errors", path.join(here, "expected", "input-errors.txt"), inputErrors.join("\n") + "\n");

// ---- 例には入力の誤りがない ----
if (!update) {
  const ds = validate(loadInput("examples/template/scenarios"));
  if (ds.length) { failed++; console.log(`FAIL examples/template に入力の誤りがある\n${lines(ds)}`); }
  else { passed++; console.log("ok   examples/template（入力の誤りなし）"); }
  console.log(`\n${passed} ok, ${failed} failed`);
}
process.exit(failed ? 1 : 0);
