// JSON Schema（schema/0.1/）で yaml を検証する。
// 使い方: node validate.mjs <kind> <file.yaml>...   kind = usecase | elements | root | config
//         node validate.mjs --all     リポジトリ内の例・テストケースをまとめて検証し、tests/schema/invalid/ が弾かれることも確かめる
// 依存: yaml, ajv
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import Ajv from "ajv";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const dir = path.join(repo, "schema/0.1");
const ajv = new Ajv({ allErrors: true, strict: false });
for (const f of fs.readdirSync(dir)) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")), f);
const validate = (kind, file) => {
  const v = ajv.getSchema(`${kind}.schema.json`);
  const ok = v(YAML.parse(fs.readFileSync(file, "utf8")));
  return { ok, errors: (v.errors ?? []).map((e) => `${e.instancePath || "/"} ${e.message}${e.params?.additionalProperty ? `: ${e.params.additionalProperty}` : ""}`) };
};
const ls = (d, re = /\.ya?ml$/) => fs.readdirSync(path.join(repo, d)).filter((f) => re.test(f)).map((f) => path.join(d, f));

let fail = 0;
const check = (kind, file, expectOk = true) => {
  const r = validate(kind, path.join(repo, file));
  const good = r.ok === expectOk;
  if (!good) fail++;
  console.log(`${good ? "ok  " : "FAIL"} ${expectOk ? "valid  " : "invalid"} ${kind.padEnd(8)} ${file}`);
  if (!good || (!expectOk && process.env.VERBOSE)) for (const e of r.errors) console.log(`       ${e}`);
};

const [kind, ...files] = process.argv.slice(2);
if (kind === "--all") {
  for (const f of ls("examples/template/scenarios/usecases")) check("usecase", f);
  for (const f of ls("examples/template/scenarios/elements")) check("elements", f);
  check("root", "examples/template/scenarios/sujigaki.yaml");
  check("config", "examples/template/sujigaki.config.yaml");
  check("config", "examples/template-java/sujigaki.config.yaml");
  for (const f of ls("tests/diagram/cases")) check("usecase", f);
  check("elements", "tests/diagram/catalog.yaml");
  for (const f of ls("tests/codegen/cases")) check("usecase", f);
  check("elements", "tests/codegen/catalog.yaml");
  for (const f of ls("tests/schema/valid")) check(path.basename(f).split("-")[0], f);
  for (const f of ls("tests/schema/invalid")) check(path.basename(f).split("-")[0], f, false);
} else {
  for (const f of files) { const r = validate(kind, f); console.log(`${r.ok ? "ok  " : "NG  "} ${f}`); r.errors.forEach((e) => console.log(`       ${e}`)); if (!r.ok) fail++; }
}
process.exit(fail ? 1 : 0);
