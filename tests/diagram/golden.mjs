// ロバストネス図の生成ルールのゴールデンテスト（設計書 §5.1）。suji 本体（dist/）の出力を expected/*.mmd と比べる。
// 使い方（先に npm run build）:
//   node golden.mjs                 … cases/*.yaml の図を expected/ と比べる（違えば exit 1）
//   node golden.mjs --update        … expected/ を書き直す（ルールを変えると決めたときだけ。差分を確認する）
//   node golden.mjs cases/TC01-baseline.yaml …   … 指定したケースだけ
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDiagram, loadFiles, mermaidCore, modelOf } from "../../dist/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const update = args[0] === "--update";
if (update) args.shift();
const cases = args.length
  ? args.map((f) => path.resolve(f))
  : fs.readdirSync(path.join(here, "cases")).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => path.join(here, "cases", f));

let failed = 0;
for (const file of cases) {
  const base = path.basename(file).replace(/\.ya?ml$/, "");
  const project = loadFiles({ elements: [path.join(here, "catalog.yaml")], usecases: [file] });
  const actual = mermaidCore(buildDiagram(modelOf(project, project.usecases[0]))) + "\n";
  const expPath = path.join(here, "expected", `${base}.mmd`);
  if (update) { fs.writeFileSync(expPath, actual); console.log(`updated ${base}`); continue; }
  const expected = fs.existsSync(expPath) ? fs.readFileSync(expPath, "utf8") : null;
  if (expected === actual) console.log(`ok   ${base}`);
  else { failed++; console.log(`FAIL ${base}\n--- expected\n${expected}--- actual\n${actual}`); }
}
if (!update) console.log(`\n${cases.length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
