// 設計書 §5.1「生成の手順」を文字どおりに実装した参照実装（検証用。suji 本体ができたら置き換える）。
// 使い方:
//   node diagram-ref.mjs <catalog.yaml> cases/*.yaml            … expected/ と比較（違えば exit 1）
//   node diagram-ref.mjs --update <catalog.yaml> cases/*.yaml   … expected/ を書き換える
//   node diagram-ref.mjs --emit <outdir> <catalog.yaml> <uc.yaml> [--format mermaid|plantuml]
//        … レビュー用の md（UC-xxx.md）だけを出力。--format（gen.diagram.format）は md に埋め込む図の形式
// 依存: yaml パッケージ
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";

const TYPE_ORDER = ["actor", "boundary", "control", "entity", "unknown", "goal"];

export function build(catalog, uc) {
  // 要素の型を引く
  const elemType = {};
  for (const [k, t] of [["actors", "actor"], ["boundaries", "boundary"], ["controls", "control"], ["entities", "entity"]]) {
    for (const [id, v] of Object.entries(catalog[k] ?? {})) elemType[id] = { type: t, label: v.label };
    for (const [id, v] of Object.entries(uc.elements?.[k] ?? {})) elemType[id] = { type: t, label: v.label };
  }

  // フロー: basics → alternates → goals の順
  const flows = [{ id: "basics", kind: "basic", steps: uc.basics ?? [] }];
  for (const a of uc.alternates ?? []) flows.push({ ...a, kind: "alt", steps: a.steps ?? [] });
  for (const g of uc.goals ?? []) flows.push({ ...g, kind: "goal", steps: g.steps ?? [], rejoin: undefined, rejoinWritten: g.rejoin !== undefined });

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

  // 入力の誤り（図に重ねる分だけ）
  const errors = [];
  for (const f of flows.filter((f) => f.kind !== "basic")) {
    if (!branchSource(f)) errors.push(`${f.id} / ${f.steps[0]?.id ?? "steps"} / path[0]: 分岐元がわからない。最初のステップの path は分岐元（ほかのフローの control ステップ）から書く (R4)`);
    if (f.rejoinWritten) errors.push(`${f.id} / rejoin: goals には rejoin を書けない (R4)`);
    if (f.rejoin && !stepById[f.rejoin]) errors.push(`${f.id} / rejoin: ${f.rejoin} は存在しないステップ (R4)`);
  }

  // 手順 1: path を展開
  const P = new Map();
  for (const f of flows) for (const s of f.steps) {
    const p = expandPath(f, s);
    if (p) P.set(s, p);
  }

  const nodes = new Map();
  let order = 0;
  const addNode = (id, type, label) => { if (!nodes.has(id)) nodes.set(id, { type, label, order: order++ }); };
  for (const f of flows) for (const s of f.steps) {
    const p = P.get(s); if (!p) continue;
    p.forEach((id, i) => {
      if (elemType[id]) addNode(id, elemType[id].type, elemType[id].label);
      else if (stepById[id]?.control) addNode(id, "control", stepById[id].text);
      else {
        addNode(id, "unknown", id);
        if (!errors.some((e) => e.includes(`path[${i}]: ${id}`) && e.startsWith(`${f.id} / ${s.id}`)))
          errors.push(`${f.id === "basics" ? "basics" : f.id} / ${s.id} / path[${i}]: ${id} は定義されていない (R3)`);
      }
    });
  }

  // 手順 2・3: 線とラベル
  const edges = new Map();
  const edgeOrder = [];
  const stepPairs = new Map(); // ステップ → 図の線（md の「展開後の path」用）
  for (const f of flows) {
    let conditionPlaced = f.kind === "basic";
    for (const s of f.steps) {
      const p = P.get(s); if (!p) continue;
      // path を線のペアに分ける: Entity はつなぎの列から外し、直前の Entity でない要素につなぐ
      // （先頭に並んだ Entity は、最初に出てくる Entity でない要素につなぐ）
      //   [B2, ServiceData, UserData]  → B2—ServiceData, B2—UserData
      //   [B2, ExampleData, B3, Screen] → B2—ExampleData, B2→B3, B3→Screen
      const isEnt = (id) => elemType[id]?.type === "entity";
      const pairs = [];
      let prev = null;
      const pending = [];
      for (const id of p) {
        if (isEnt(id)) { if (prev) pairs.push([prev, id]); else pending.push(id); continue; }
        if (prev) pairs.push([prev, id]);
        else for (const ent of pending) pairs.push([id, ent]);
        prev = id;
      }
      stepPairs.set(s, pairs);
      for (const [x, y] of pairs) {
        const undirected = [x, y].some((id) => elemType[id]?.type === "entity");
        // 線はフローごと・向きごと（違うフロー、逆向きの線はまとめない。Entity との線だけ向きを問わない）
        const key = `${f.id}:${undirected ? [x, y].sort().join("|") : `${x}>${y}`}`;
        if (!edges.has(key)) { edges.set(key, { first: [x, y], dirs: new Set(), basic: false, labels: [], steps: [] }); edgeOrder.push(key); }
        const e = edges.get(key);
        e.dirs.add(`${x}>${y}`);
        if (f.kind === "basic") e.basic = true;
        e.steps.push(s);
        let label = null;
        if (!conditionPlaced) { label = f.condition; conditionPlaced = true; }      // 分岐の最初の線 = condition
        else if (f.kind === "basic" && !s.control) label = s.text;                 // 基本フローの人の操作 = text
        if (label && !e.labels.includes(label)) e.labels.push(label);
      }
    }
  }

  // 重複した線の整理: 同じ 2 ノード・同じ向き（Entity との線は向きを問わない）の線が複数のフローにあるときは、
  // ラベルのある線を残し、ラベルのない線を消す。全部ラベルなしなら最初の 1 本だけ残す。ラベルのある線同士はどちらも残す
  {
    const groups = new Map();
    for (const key of edgeOrder) {
      const [x, y] = edges.get(key).first;
      const undirected = [x, y].some((id) => elemType[id]?.type === "entity");
      const gk = undirected ? [x, y].sort().join("|") : `${x}>${y}`;
      if (!groups.has(gk)) groups.set(gk, []);
      groups.get(gk).push(key);
    }
    const drop = new Set();
    for (const keys of groups.values()) {
      if (keys.length < 2) continue;
      const labeled = keys.filter((k) => edges.get(k).labels.length);
      const keep = labeled.length ? new Set(labeled) : new Set([keys[0]]);
      for (const k of keys) if (!keep.has(k)) drop.add(k);
    }
    for (let i = edgeOrder.length - 1; i >= 0; i--) if (drop.has(edgeOrder[i])) { edges.delete(edgeOrder[i]); edgeOrder.splice(i, 1); }
  }

  // 始点・終点
  const flowEnd = (f) => {
    const last = f.steps.filter((s) => P.get(s)?.length).at(-1);
    if (!last) return null;
    return last.control ? last.id : P.get(last).at(-1);
  };
  const rejoinTarget = (s) => {
    const p = s && P.get(s);
    if (!p?.length) return null;
    if (s.control) return s.id;
    return p.find((id) => elemType[id]?.type === "boundary") ?? p[0];
  };

  // 手順 4: 合流
  const extra = [];
  for (const f of flows.filter((f) => f.rejoin)) {
    const from = flowEnd(f), to = rejoinTarget(stepById[f.rejoin]);
    // 同じ向きの線が path ですでにあれば引かない（同じ矢印が 2 本になるため）
    const exists = edgeOrder.some((k) => { const [x, y] = edges.get(k).first; return x === from && y === to; });
    if (from && to && from !== to && !exists) extra.push({ from, to, kind: "rejoin" });
  }

  // ゴール名（図には描かない。md の goals 一覧・Scenes 型・テストで使う）
  const goalFlows = [], errorsInfo = [];
  const hasGoals = flows.some((f) => f.kind === "goal");
  for (const f of flows) {
    if (f.kind === "basic" && hasGoals) continue; // goals があれば基本フローは分岐までの共通部分
    const lastText = f.steps.at(-1)?.text;
    if (!lastText) { if (f.kind !== "basic") errorsInfo.push(`${f.id} にステップがなく、テストの名前を作れない (R8)`); continue; }
    const label = f.kind === "basic" || !f.condition ? lastText : `${f.condition}_${lastText}`;
    goalFlows.push({ flow: f, label });
  }

  // 手順 5: 描くノードを決める（線・合流の端になった要素だけ）
  const used = new Set();
  for (const key of edgeOrder) edges.get(key).first.forEach((n) => used.add(n));
  for (const x of extra) { used.add(x.from); used.add(x.to); }
  for (const [id, n] of [...nodes]) if (!used.has(id)) nodes.delete(id);

  return { uc, nodes, edges, edgeOrder, extra, goalFlows, errorsInfo, errors, flows, P, stepById, stepPairs, elemType };
}

const mid = (id) => id.replace(/[^A-Za-z0-9_]/g, "_");
const sortedNodes = (nodes) => [...nodes.entries()].sort((a, b) => (TYPE_ORDER.indexOf(a[1].type) - TYPE_ORDER.indexOf(b[1].type)) || a[1].order - b[1].order);
const isEntityEdge = (g, x, y) => g.nodes.get(x)?.type === "entity" || g.nodes.get(y)?.type === "entity";

export function mermaidCore(g) {
  const shape = { actor: (l) => `["👤 ${l}"]`, boundary: (l) => `[/${l}/]`, control: (l) => `((${l}))`, entity: (l) => `[(${l})]`, goal: (l) => `(["${l}"])`, unknown: (l) => `["${l}"]` };
  const out = ["flowchart LR"];
  for (const [id, n] of sortedNodes(g.nodes)) out.push(`  ${mid(id)}${shape[n.type](n.label)}:::${n.type}`);
  out.push("");
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key);
    const [x, y] = e.first;
    let op;
    if (isEntityEdge(g, x, y)) op = e.basic ? "---" : "-.-";
    else if (e.dirs.size === 2) op = e.basic ? "<-->" : "<-.->";
    else op = e.basic ? "-->" : "-.->";
    const lbl = e.labels.length ? `|"${e.labels.join("<br>")}"|` : "";
    out.push(`  ${mid(x)} ${op}${lbl} ${mid(y)}`);
  }
  for (const x of g.extra) out.push(x.kind === "rejoin" ? `  ${mid(x.from)} -.-> ${mid(x.to)}` : `  ${mid(x.from)} ==> ${mid(x.to)}`);
  return out.join("\n");
}

const LEGEND = "Actor（👤）/ Boundary（平行四辺形）/ Control（円）/ Entity（円柱）。矢印の向き = 処理の流れ（path の順）/ Entity との接続は矢印なしの線 / 灰色の実線 = 基本フロー / 灰色の破線 = 分岐（alternates・goals。最初の線に condition）";

function mermaidFull(g) {
  const core = mermaidCore(g).split("\n");
  return [
    "%%{init: {'theme': 'default'}}%%",
    core[0],
    "  %% 列: Actor → Boundary → Control → Entity。矢印は path の順（処理の流れ）",
    ...core.slice(1),
    "",
    "  classDef actor fill:#fff7e6,stroke:#d48806,color:#000",
    "  classDef boundary fill:#e6f4ff,stroke:#1677ff,color:#000",
    "  classDef control fill:#f6ffed,stroke:#389e0d,color:#000",
    "  classDef entity fill:#f9f0ff,stroke:#722ed1,color:#000",
    "  classDef unknown fill:#fff1f0,stroke:#cf1322,stroke-dasharray:4 3,color:#000",
    "  linkStyle default stroke:#595959,stroke-width:1.5px",
  ].join("\n");
}

function plantuml(g, src) {
  const kw = { actor: "actor   ", boundary: "boundary", control: "control ", entity: "entity  ", goal: "usecase ", unknown: "rectangle" };
  const out = [`@startuml ${g.uc.id}`, `' ${g.uc.id} ${g.uc.name} (controller: ${g.uc.controller})`, `' 生成元: ${src}`, `' ${LEGEND}`, "left to right direction", ""];
  for (const [id, n] of sortedNodes(g.nodes)) out.push(`${kw[n.type]} "${n.label}" as ${mid(id)}${n.type === "unknown" ? " #line.dashed;line:red" : ""}`);
  out.push("");
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key);
    const [x, y] = e.first;
    let op;
    if (isEntityEdge(g, x, y)) op = e.basic ? "--" : "..";
    else if (e.dirs.size === 2) op = e.basic ? "<-->" : "<..>";
    else op = e.basic ? "-->" : "..>";
    out.push(`${mid(x)} ${op} ${mid(y)}${e.labels.length ? " : " + e.labels.join("\\n") : ""}`);
  }
  for (const x of g.extra) out.push(x.kind === "rejoin" ? `${mid(x.from)} ..> ${mid(x.to)}` : `${mid(x.from)} ==> ${mid(x.to)}`);
  out.push("@enduml");
  return out.join("\n");
}

function markdown(g, src, mm, format = "mermaid", puml = "") {
  const { uc } = g;
  const scenes = uc.controller[0].toUpperCase() + uc.controller.slice(1) + "Scenes";
  const label = (id) => g.nodes.get(id)?.label ?? id;
  const kindName = { basic: "基本フロー", alt: "代替フロー", goal: "ゴール" };
  const lines = [
    `# ${uc.id} ${uc.name} — ロバストネス図`, "",
    `生成元: \`${src}\`（controller: \`${uc.controller}\` → \`${scenes}\`）`, "",
    LEGEND, "",
    ...(format === "plantuml" ? ["```plantuml", puml, "```", ""]
      : ["```mermaid", mm, "```", ""]),
    "## goals 一覧（テストはルートごと。§5.3）", "",
    "| ID | 分岐の条件 | ゴール | 行き着く先 |", "|---|---|---|---|",
  ];
  for (const { flow: f, label: gl } of g.goalFlows) {
    const route = [];
    for (const s of f.steps) { const p = g.P.get(s); if (p) for (const id of p) if (route.at(-1) !== label(id)) route.push(label(id)); }
    lines.push(`| ${f.id} | ${f.condition ?? "—"} | ${gl} | ${route.join(" → ")} |`);
  }
  lines.push("", "## 接続の一覧", "", "| 接続（矢印の向き） | 種類 | ラベル | 線 |", "|---|---|---|---|");
  const tn = (t) => ({ actor: "Actor", boundary: "Boundary", control: "Control", entity: "Entity", unknown: "未定義" }[t]);
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key);
    const [x, y] = e.first;
    const ent = isEntityEdge(g, x, y);
    const arrow = ent ? `${label(x)} ― ${label(y)}（矢印なし）` : `${label(x)} ${e.dirs.size === 2 ? "↔" : "→"} ${label(y)}`;
    lines.push(`| ${arrow} | ${tn(g.nodes.get(x)?.type)}–${tn(g.nodes.get(y)?.type)} | ${e.labels.join(" / ") || "—"} | ${e.basic ? "実線" : "破線"} |`);
  }
  for (const x of g.extra.filter((x) => x.kind === "rejoin")) lines.push(`| ${label(x.from)} → ${label(x.to)} | 合流（rejoin） | — | 破線 |`);
  lines.push("", "## 展開後の path（yaml がどう解釈されたか）", "",
    "自分の ID の自動補完、Entity のつなぎ方などを適用した結果。書いた意図と違えば yaml を直す。", "",
    "| ステップ | 書いた path | 展開後 | 図の線 |", "|---|---|---|---|");
  const fmtPath = (p) => `\`[${p.join(", ")}]\``;
  for (const f of g.flows) for (const s of f.steps) {
    const flowTag = f.kind === "basic" ? "" : `${f.id} / `;
    if (s.path === undefined || s.path === null) { lines.push(`| ${flowTag}${s.id} | （省略） | — | 図に出ない |`); continue; }
    const pairs = g.stepPairs.get(s) ?? [];
    const lineText = pairs.map(([x, y]) => {
      const ent = g.elemType[x]?.type === "entity" || g.elemType[y]?.type === "entity";
      return `${x} ${ent ? "—" : "→"} ${y}`;
    }).join("<br>") || "（線なし）";
    const expanded = g.P.get(s);
    const same = expanded.length === s.path.length;
    lines.push(`| ${flowTag}${s.id} | ${fmtPath(s.path)} | ${same ? "同じ" : fmtPath(expanded) + "（自分の ID を補完）"} | ${lineText} |`);
  }
  lines.push("", "## Validator の結果（入力チェック）", "");
  const infos = g.errorsInfo.map((x) => `- info: ${x}`);
  if (!g.errors.length && !infos.length) lines.push("- 入力の誤りなし");
  for (const e of g.errors) lines.push(`- error: ${e}`);
  lines.push(...infos);
  return lines.join("\n") + "\n";
}

// ---- CLI ----
const args = process.argv.slice(2);
const load = (p) => YAML.parse(fs.readFileSync(p, "utf8"));
if (args[0] === "--emit") {
  const fi = args.indexOf("--format");
  const format = fi === -1 ? "mermaid" : args.splice(fi, 2)[1];
  if (!["mermaid", "plantuml"].includes(format)) { console.error(`--format は mermaid | plantuml（${format}）`); process.exit(2); }
  const [, outDir, catalogPath, ucPath] = args;
  const g = build(load(catalogPath), load(ucPath));
  const src = path.relative(path.resolve(ucPath, "../../.."), path.resolve(ucPath));
  const mm = mermaidFull(g);
  const puml = plantuml(g, src);
  fs.mkdirSync(outDir, { recursive: true });
  const id = g.uc.id;
  fs.writeFileSync(path.join(outDir, `${id}.md`), markdown(g, src, mm, format, puml));
  console.log(`wrote ${outDir}/${id}.md`);
} else {
  const update = args[0] === "--update";
  if (update) args.shift();
  const [catalogPath, ...casePaths] = args;
  const catalog = load(catalogPath);
  let failed = 0;
  for (const f of casePaths) {
    const mermaid = mermaidCore(build(catalog, load(f)));
    const base = path.basename(f, ".yaml");
    const expPath = path.join(path.dirname(f), "..", "expected", `${base}.mmd`);
    if (update) { fs.writeFileSync(expPath, mermaid + "\n"); console.log(`updated ${base}`); continue; }
    const exp = fs.existsSync(expPath) ? fs.readFileSync(expPath, "utf8") : null;
    if (exp === mermaid + "\n") console.log(`ok   ${base}`);
    else { failed++; console.log(`FAIL ${base}\n--- expected\n${exp}\n--- actual\n${mermaid}`); }
  }
  if (failed) process.exit(1);
}
