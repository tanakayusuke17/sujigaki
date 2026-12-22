// コード生成（Scenes 型・テスト雛形）のゴールデンテスト。設計書 §5.2 / §5.3 / §5.5
//
// 使い方:
//   node golden.mjs                 … cases/*.yaml と examples/ を生成し、expected/ と例の生成物に比べる（違えば exit 1）
//   node golden.mjs --update        … expected/ と例の生成物を書き直す（ルールを変えると決めたときだけ）
//   node golden.mjs cases/CG01-login.yaml …   … 指定したケースだけ（examples は比べない）
//
// 1 ケースにつき expected/<ケース>/ に次を置く:
//   context.json        … 生成用のデータ（TS 用）。ルールはここで決まる（§5.5）
//   <Name>.ts / <Name>.test.ts        … TypeScript / Vitest
//   <Name>.java / <Name>Test.java     … Java / JUnit 5
// 生成の条件は既定で TS: entities.from = ./src/domain（Scenes 型は src/generated/scenes/ に置く）、
// Java: entities.from = com.example.app.domain、package = com.example.app。ケースごとの変更は options.yaml に書く。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { buildContext, render } from "./codegen-ref.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const read = (f) => YAML.parse(fs.readFileSync(f, "utf8")) ?? {};

const args = process.argv.slice(2);
const update = args[0] === "--update";
if (update) args.shift();
const caseFiles = args.length
  ? args.map((f) => path.resolve(f))
  : fs.readdirSync(path.join(here, "cases")).filter((f) => /\.ya?ml$/.test(f)).sort().map((f) => path.join(here, "cases", f));

let failed = 0, passed = 0, written = 0;

// 1 ファイルを比べる（--update なら書く）
const check = (label, file, actual) => {
  if (update) {
    const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
    if (old !== actual) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, actual); written++; console.log(`wrote ${path.relative(repo, file)}`); }
    return true;
  }
  if (!fs.existsSync(file)) { console.log(`FAIL ${label}: ${path.relative(repo, file)} がない（--update で作る）`); return false; }
  const expected = fs.readFileSync(file, "utf8");
  if (expected === actual) return true;
  console.log(`FAIL ${label}: ${path.relative(repo, file)}`);
  const e = expected.split("\n"), a = actual.split("\n");
  for (let i = 0, shown = 0; i < Math.max(e.length, a.length) && shown < 20; i++) {
    if (e[i] === a[i]) continue;
    shown++;
    console.log(`  ${i + 1}行目\n    - ${e[i] ?? "（なし）"}\n    + ${a[i] ?? "（なし）"}`);
  }
  return false;
};
const result = (label, ok, note = "") => { ok ? passed++ : failed++; if (ok && !update) console.log(`ok   ${label}${note}`); };

// ---- ケース（cases/*.yaml → expected/<ケース>/）----
const catalog = read(path.join(here, "catalog.yaml"));
const optionsAll = read(path.join(here, "options.yaml"));
const PROJECT = path.resolve("/project");   // 仮のプロジェクトのルート（TS の相対 import を決めるためだけに使う）

for (const file of caseFiles) {
  const name = path.basename(file).replace(/\.ya?ml$/, "");
  const uc = read(file);
  const o = optionsAll[name] ?? {};
  const langs = o.langs ?? ["typescript", "java"];
  const ts = { entitiesFrom: "./src/domain", ...o.typescript };
  const java = { entitiesFrom: "com.example.app.domain", pkg: "com.example.app", ...o.java };
  const source = `cases/${path.basename(file)}`;
  const dir = path.join(here, "expected", name);
  let ok = true, scenesName = "";

  if (langs.includes("typescript")) {
    const ctx = buildContext(catalog, uc, source, {
      lang: "typescript", entitiesFrom: ts.entitiesFrom ?? undefined, projectRoot: PROJECT,
      scenesOut: path.join(PROJECT, "src/generated/scenes/_.ts"),
    });
    scenesName = ctx.scenes.name;
    const out = render(ctx, { lang: "typescript" });
    ok = check(name, path.join(dir, "context.json"), JSON.stringify(ctx, null, 2) + "\n") && ok;
    ok = check(name, path.join(dir, `${scenesName}.ts`), out.scenes) && ok;
    ok = check(name, path.join(dir, `${scenesName}.test.ts`), out.test) && ok;
  }
  if (langs.includes("java")) {
    const ctx = buildContext(catalog, uc, source, { lang: "java", entitiesFrom: java.entitiesFrom ?? undefined, pkg: java.pkg });
    scenesName = ctx.scenes.name;
    const out = render(ctx, { lang: "java", pkg: java.pkg });
    ok = check(name, path.join(dir, `${scenesName}.java`), out.scenes) && ok;
    ok = check(name, path.join(dir, `${scenesName}Test.java`), out.test) && ok;
  }
  // expected/ に、もう生成しないファイルが残っていないか
  if (!update && fs.existsSync(dir)) {
    const want = new Set([
      ...(langs.includes("typescript") ? ["context.json", `${scenesName}.ts`, `${scenesName}.test.ts`] : []),
      ...(langs.includes("java") ? [`${scenesName}.java`, `${scenesName}Test.java`] : []),
    ]);
    for (const f of fs.readdirSync(dir)) if (!want.has(f)) { ok = false; console.log(`FAIL ${name}: expected/${name}/${f} は生成されない（古いファイル）`); }
  }
  result(name, ok, langs.length < 2 ? `（${langs.join(", ")} のみ）` : "");
}

// ---- 例（examples/）の生成物が、いまの参照実装・テンプレートの出力と同じか ----
if (!args.length) {
  const ex = path.join(repo, "examples/template");
  const scenarios = path.join(ex, "scenarios");
  const exCatalog = {};
  for (const f of fs.readdirSync(path.join(scenarios, "elements")).filter((f) => /\.ya?ml$/.test(f)).sort())
    for (const [kind, items] of Object.entries(read(path.join(scenarios, "elements", f)))) exCatalog[kind] = { ...exCatalog[kind], ...items };
  const tsConfig = read(path.join(ex, "sujigaki.config.yaml"));
  const javaRoot = path.join(repo, "examples/template-java");
  const javaConfig = read(path.join(javaRoot, "sujigaki.config.yaml"));
  const pkg = javaConfig.gen.code.package;
  const pkgDir = pkg.replaceAll(".", "/");

  for (const f of fs.readdirSync(path.join(scenarios, "usecases")).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const uc = read(path.join(scenarios, "usecases", f));
    const source = `scenarios/usecases/${f}`;
    const name = uc.controller[0].toUpperCase() + uc.controller.slice(1) + "Scenes";
    const label = `examples ${uc.id}`;
    let ok = true;

    const tsScenes = path.join(ex, tsConfig.gen.code.out.generated, "scenes", `${name}.ts`);
    const tsCtx = buildContext(exCatalog, uc, source, { lang: "typescript", entitiesFrom: tsConfig.gen.code.entities?.from, projectRoot: ex, scenesOut: tsScenes });
    const tsOut = render(tsCtx, { lang: "typescript" });
    ok = check(label, tsScenes, tsOut.scenes) && ok;
    ok = check(label, path.join(ex, tsConfig.gen.test.out, `${name}.test.ts`), tsOut.test) && ok;

    const jCtx = buildContext(exCatalog, uc, source, { lang: "java", entitiesFrom: javaConfig.gen.code.entities?.from, pkg });
    const jOut = render(jCtx, { lang: "java", pkg });
    ok = check(label, path.join(javaRoot, javaConfig.gen.code.out.generated, pkgDir, "scenes", `${name}.java`), jOut.scenes) && ok;
    ok = check(label, path.join(javaRoot, javaConfig.gen.test.out, pkgDir, `${name}Test.java`), jOut.test) && ok;
    result(label, ok);
  }
}

if (update) console.log(`${written} ファイルを書き直した。差分を確認すること`);
else console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
