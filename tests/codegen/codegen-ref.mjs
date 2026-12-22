// Scenes 型・テスト雛形の参照実装（設計書 §5.2 / §5.3 / §5.5）。suji 本体ができたら置き換える。
// 生成は 2 段: yaml → 生成用のデータ（コンテキスト。ルールはここで決める）→ テンプレートで書き出す。
//
// 使い方:
//   node codegen-ref.mjs --lang typescript|java <catalog.yaml> <uc.yaml> \
//        --scenes-out <file> --test-out <file> [--config sujigaki.config.yaml] [--package com.example.app]
//        [--templates .sujigaki/templates] [--dump-context]
//   ゴールデンテスト（cases/*.yaml → expected/）は golden.mjs。このファイルは import しても CLI を動かさない
// Entity の型は生成しない。呼び出し元のアプリにある型を import する（§5.2）。
//   import 元: カタログの entities.<ID>.from → なければ config の gen.code.entities.from
// 依存: yaml, eta
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { Eta } from "eta";

const CONTEXT_VERSION = "1";
const here = path.dirname(fileURLToPath(import.meta.url));
const BUILTIN = path.resolve(here, "../../src/generators");

// ---- yaml → 生成用のデータ ----
export function buildContext(catalog, uc, source, { lang = "typescript", entitiesFrom, projectRoot = ".", scenesOut, pkg } = {}) {
  const entities = { ...(catalog.entities ?? {}), ...(uc.elements?.entities ?? {}) };

  const flows = [{ id: "basics", kind: "basic", steps: uc.basics ?? [] }];
  for (const a of uc.alternates ?? []) flows.push({ ...a, kind: "alt", steps: a.steps ?? [] });
  for (const g of uc.goals ?? []) flows.push({ ...g, kind: "goal", steps: g.steps ?? [], rejoin: undefined });
  const stepById = {}, flowOf = {};
  for (const f of flows) for (const s of f.steps) { stepById[s.id] = s; flowOf[s.id] = f; }

  // 分岐元（§3）: 分岐の最初のステップの、書いた path の先頭。ほかのフローの control ステップでなければ「わからない」（R4）
  const branchSource = (f) => {
    const head = f.steps[0]?.path?.[0];
    return stepById[head]?.control && flowOf[head] !== f ? head : null;
  };
  // path の展開: control で自分の ID がなければ補う。分岐の最初のステップは分岐元のすぐ後ろ、それ以外は先頭
  const expandPath = (f, s) => {
    if (!Array.isArray(s.path)) return null;
    const p = [...s.path];
    if (s.control && !p.includes(s.id)) {
      if (f.kind !== "basic" && s === f.steps[0] && branchSource(f)) p.splice(1, 0, s.id);
      else p.unshift(s.id);
    }
    return p;
  };
  const expanded = (s) => expandPath(flowOf[s.id], s);

  // key（§5.2）: basics は text、分岐は condition_text
  const normalize = (t) => String(t).replace(/[\s、。,.!?！？「」『』()（）\[\]{}<>:;'"`/\\|+*=^~#$%&@-]/g, "_");
  const key = (f, s) => {
    if (f.kind === "basic") return normalize(s.text);
    return normalize(f.condition ? `${f.condition}_${s.text}` : s.text);
  };
  const args = (s) => (expanded(s) ?? [])
    .filter((id) => entities[id])
    .map((id) => ({ name: normalize(entities[id].label ?? id), type: entities[id].type ?? id }));

  const group = { basic: "basics", alt: "alternatives", goal: "goals" };
  const groups = { basics: [], alternatives: [], goals: [] };
  for (const f of flows) for (const s of f.steps) {
    const list = groups[group[f.kind]];
    let k = key(f, s);
    if (list.some((x) => x.key === k)) k = `${k}_${normalize(s.id)}`; // R9
    list.push({ key: k, stepId: s.id, flowId: f.id, args: args(s) });
  }
  // goals が 1 つもないときは、基本フローの最後のステップを goals にも入れる（基本フロー自体の結末として 1 テストにする。§5.2）
  const lastBasic = flows[0].steps.at(-1);
  if (!flows.some((f) => f.kind === "goal") && lastBasic) {
    const b = groups.basics.find((x) => x.stepId === lastBasic.id);
    groups.goals.push({ ...b, args: [...b.args] });
  }
  const keyOf = (s) => Object.values(groups).flat().find((x) => x.stepId === s.id).key;
  const usedIds = [];
  for (const s of flows.flatMap((f) => f.steps)) for (const id of expanded(s) ?? []) if (entities[id] && !usedIds.includes(id)) usedIds.push(id);
  const usedEntities = usedIds.map((id) => ({
    id, label: entities[id].label ?? id, type: entities[id].type ?? id, from: entities[id].from ?? entitiesFrom ?? null,
  }));
  // import 文（import 元ごとにまとめる）。import 元がない Entity は import しない（コンパイルエラーで気づける）
  // TS: "./" "../" で始まる import 元はプロジェクトのルートからのパスとみなし、Scenes 型のファイルからの相対パスに直す
  const spec = (from) => {
    if (lang !== "typescript" || !/^\.\.?\//.test(from) || !scenesOut) return from;
    let rel = path.relative(path.dirname(path.resolve(scenesOut)), path.resolve(projectRoot, from)).split(path.sep).join("/");
    return rel.startsWith(".") ? rel : "./" + rel;
  };
  const imports = [];
  for (const e of usedEntities.filter((e) => e.from)) {
    if (lang === "java" && e.from === `${pkg}.scenes`) continue;
    const from = spec(e.from);
    let im = imports.find((x) => x.from === from);
    if (!im) imports.push(im = { from, types: [] });
    if (!im.types.includes(e.type)) im.types.push(e.type);
  }

  // ---- ルート（§5.3）----
  // 分岐元がわからない分岐（R4）はどこからも入れないので、ルートを作らない
  const branchesAt = {};
  for (const f of flows.filter((f) => f.kind !== "basic")) {
    const src = branchSource(f);
    if (src) (branchesAt[src] ??= []).push(f);
  }
  const linked = (a, b) => [expanded(a) ?? [], expanded(b) ?? []]
    .some((p) => p.some((id, i) => id === a.id && p.slice(i + 1).includes(b.id)));

  const routes = [];
  const walk = (stepId, conds, used, depth) => {
    if (depth > 200) return;
    const s = stepById[stepId], f = flowOf[stepId];
    const next = f.steps[f.steps.indexOf(s) + 1];
    const all = branchesAt[stepId] ?? [];
    for (const b of all.filter((b) => !used.has(b.id) && b.steps.length))
      walk(b.steps[0].id, [...conds, b], new Set([...used, b.id]), depth + 1);
    if (next) { if (!all.length || linked(s, next)) walk(next.id, conds, used, depth + 1); return; }
    if (f.rejoin && stepById[f.rejoin]) { walk(f.rejoin, conds, used, depth + 1); return; }
    if (all.length) return;
    if (f.kind === "basic" && flows.some((x) => x.kind === "goal")) return;
    routes.push({ conds, end: s, endFlow: f });
  };
  if (flows[0].steps.length) walk(flows[0].steps[0].id, [], new Set(), 0);

  // describe の木（1 つの describe に it は 1 つ。同じ名前の describe は並べる）
  const root = { name: `${uc.id} ${uc.name}`, its: [], children: [] };
  for (const r of routes) {
    let conds = r.conds;
    if (conds.at(-1) === r.endFlow) conds = conds.slice(0, -1);
    let node = root;
    conds.forEach((c, i) => {
      const same = node.children.filter((x) => x.name === c.condition);
      let child = i === conds.length - 1 ? same.find((x) => !x.its.length) : same[0];
      if (!child) { child = { name: c.condition, its: [], children: [] }; node.children.push(child); }
      node = child;
    });
    const name = keyOf(r.end);
    if (!node.its.includes(name)) node.its.push(name);
  }
  const number = (n) => {
    const count = {}, seen = {};
    for (const c of n.children) count[c.name] = (count[c.name] ?? 0) + 1;
    for (const c of n.children) { seen[c.name] = (seen[c.name] ?? 0) + 1; c.nth = seen[c.name]; c.sameNameCount = count[c.name]; number(c); }
  };
  number(root);

  return {
    version: CONTEXT_VERSION,
    source,
    uc: { id: uc.id, name: uc.name, controller: uc.controller },
    scenes: {
      name: uc.controller[0].toUpperCase() + uc.controller.slice(1) + "Scenes",
      groups,
      tests: [...groups.alternatives, ...groups.goals].map((x) => x.key),
      entities: usedEntities,
      imports,
    },
    testTree: root,
    routes: routes.length,
  };
}

// ---- テンプレートで書き出す ----
export const TEMPLATE_FILES = {
  typescript: { scenes: "code/templates/typescript/scenes.ts.eta", test: "test/templates/vitest/scenes-test.ts.eta" },
  java: { scenes: "code/templates/java/scenes.java.eta", test: "test/templates/junit5/scenes-test.java.eta" },
};

// 解決順: プロジェクトのテンプレート（.sujigaki/templates/、templates/ を除いたパス）→ 同梱
const resolveTemplate = (rel, projectTemplates) => {
  if (projectTemplates) {
    const p = path.join(projectTemplates, rel.replace("/templates/", "/"));
    if (fs.existsSync(p)) return p;
  }
  return path.join(BUILTIN, rel);
};

// コンテキストから Scenes 型・テスト雛形の文字列を作る → { scenes, test }
export function render(ctx, { lang = "typescript", pkg = "com.example.app", projectTemplates } = {}) {
  const eta = new Eta({ autoEscape: false, autoTrim: false, useWith: false });
  const one = (rel) => eta.renderString(fs.readFileSync(resolveTemplate(rel, projectTemplates), "utf8"), {
    ...ctx,
    options: { package: pkg },
    ident: (t) => String(t).replace(/[^\p{L}\p{N}_$]/gu, "_"),
  }).replace(/\n{3,}/g, "\n\n");
  const files = TEMPLATE_FILES[lang];
  return { scenes: one(files.scenes), test: one(files.test) };
}

// ---- CLI ----
function main() {
  const argv = process.argv.slice(2);
  const opt = (name) => { const i = argv.indexOf(name); if (i === -1) return undefined; const v = argv[i + 1]; argv.splice(i, 2); return v; };
  const flag = (name) => { const i = argv.indexOf(name); if (i === -1) return false; argv.splice(i, 1); return true; };
  const lang = opt("--lang") ?? "typescript";
  const scenesOut = opt("--scenes-out");
  const testOut = opt("--test-out");
  const configPath = opt("--config");
  const config = configPath ? YAML.parse(fs.readFileSync(configPath, "utf8")) ?? {} : {};
  const pkg = opt("--package") ?? config.gen?.code?.package ?? "com.example.app";
  const projectRoot = configPath ? path.dirname(path.resolve(configPath)) : process.cwd();
  const projectTemplates = opt("--templates");
  const dump = flag("--dump-context");
  const [catalogPath, ucPath] = argv;

  const catalog = YAML.parse(fs.readFileSync(catalogPath, "utf8"));
  const uc = YAML.parse(fs.readFileSync(ucPath, "utf8"));

  const source = ucPath.replace(/^.*scenarios\//, "scenarios/");
  const ctx = buildContext(catalog, uc, source, { lang, entitiesFrom: config.gen?.code?.entities?.from, projectRoot, scenesOut, pkg });
  if (dump) { console.log(JSON.stringify(ctx, null, 2)); process.exit(0); }

  const out = render(ctx, { lang, pkg, projectTemplates });
  for (const [kind, file] of [["scenes", scenesOut], ["test", testOut]]) {
    if (file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, out[kind]); console.error(`wrote ${file}`); }
    else console.log(out[kind]);
  }
  console.error(`routes: ${ctx.routes}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
