// ロバストネス図の書き出し（設計書 §5.1）。出すのはレビュー用の md だけ（図は Mermaid か PlantUML のコードブロック）。
import { modelOf, scenesName } from "../../ir/model.js";
import type { Project, UseCase } from "../../ir/types.js";
import { formatDiagnostic, validateUseCase, type Diagnostic } from "../../validator/index.js";
import { buildDiagram, isEntityEdge, type Diagram, type NodeType } from "./graph.js";

export { buildDiagram, type Diagram } from "./graph.js";
export type DiagramFormat = "mermaid" | "plantuml";

const TYPE_ORDER: NodeType[] = ["actor", "boundary", "control", "entity", "unknown"];
const TYPE_NAME: Record<NodeType, string> = { actor: "Actor", boundary: "Boundary", control: "Control", entity: "Entity", unknown: "未定義" };
const LEGEND = "Actor（👤）/ Boundary（平行四辺形）/ Control（円）/ Entity（円柱）。矢印の向き = 処理の流れ（path の順）/ Entity との接続は矢印なしの線 / 灰色の実線 = 基本フロー / 灰色の破線 = 分岐（alternates・goals。最初の線に condition）";

/** ノードの ID: 英数字と _ 以外を _ に置き換える（A1-1 → A1_1） */
const mid = (id: string) => id.replace(/[^A-Za-z0-9_]/g, "_");
/** ノードの並び: Actor → Boundary → Control → Entity、同じ種類の中では path に最初に出てきた順 */
const sortedNodes = (g: Diagram) => [...g.nodes.entries()].sort((a, b) => (TYPE_ORDER.indexOf(a[1].type) - TYPE_ORDER.indexOf(b[1].type)) || a[1].order - b[1].order);

/** 図の本体（ノードと線）。ゴールデンテストはこれを比べる */
export function mermaidCore(g: Diagram): string {
  const shape: Record<NodeType, (l: string) => string> = {
    actor: (l) => `["👤 ${l}"]`, boundary: (l) => `[/${l}/]`, control: (l) => `((${l}))`, entity: (l) => `[(${l})]`, unknown: (l) => `["${l}"]`,
  };
  const out = ["flowchart LR"];
  for (const [id, n] of sortedNodes(g)) out.push(`  ${mid(id)}${shape[n.type](n.label)}:::${n.type}`);
  out.push("");
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key)!;
    const [x, y] = e.first;
    let op: string;
    if (isEntityEdge(g, x, y)) op = e.basic ? "---" : "-.-";
    else if (e.dirs.size === 2) op = e.basic ? "<-->" : "<-.->";
    else op = e.basic ? "-->" : "-.->";
    const lbl = e.labels.length ? `|"${e.labels.join("<br>")}"|` : "";
    out.push(`  ${mid(x)} ${op}${lbl} ${mid(y)}`);
  }
  for (const r of g.rejoins) out.push(`  ${mid(r.from)} -.-> ${mid(r.to)}`);
  return out.join("\n");
}

/** md に埋め込む Mermaid（テーマと線の色を固定する） */
export function mermaid(g: Diagram): string {
  const core = mermaidCore(g).split("\n");
  return [
    "%%{init: {'theme': 'default'}}%%",
    core[0]!,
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

/** PlantUML（正式なロバストネス記号） */
export function plantuml(g: Diagram, source: string): string {
  const { uc } = g.model;
  const kw: Record<NodeType, string> = { actor: "actor   ", boundary: "boundary", control: "control ", entity: "entity  ", unknown: "rectangle" };
  const out = [`@startuml ${uc.id}`, `' ${uc.id} ${uc.name} (controller: ${uc.controller})`, `' 生成元: ${source}`, `' ${LEGEND}`, "left to right direction", ""];
  for (const [id, n] of sortedNodes(g)) out.push(`${kw[n.type]} "${n.label}" as ${mid(id)}${n.type === "unknown" ? " #line.dashed;line:red" : ""}`);
  out.push("");
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key)!;
    const [x, y] = e.first;
    let op: string;
    if (isEntityEdge(g, x, y)) op = e.basic ? "--" : "..";
    else if (e.dirs.size === 2) op = e.basic ? "<-->" : "<..>";
    else op = e.basic ? "-->" : "..>";
    out.push(`${mid(x)} ${op} ${mid(y)}${e.labels.length ? " : " + e.labels.join("\\n") : ""}`);
  }
  for (const r of g.rejoins) out.push(`${mid(r.from)} ..> ${mid(r.to)}`);
  out.push("@enduml");
  return out.join("\n");
}

export interface DiagramOptions {
  /** md に埋め込む図の形式（gen.diagram.format） */
  format?: DiagramFormat;
  /** 生成元として md に書くパス */
  source?: string;
  /** Validator の結果（省略時はこの UC をチェックする） */
  diagnostics?: Diagnostic[];
}

/** レビュー用の md（UC-xxx.md）: 図 ＋ goals 一覧 ＋ 接続の一覧 ＋ 展開後の path ＋ Validator の結果 */
export function renderDiagramMarkdown(project: Project, uc: UseCase, { format = "mermaid", source = uc.file, diagnostics }: DiagramOptions = {}): string {
  const m = modelOf(project, uc);
  const g = buildDiagram(m);
  const label = (id: string) => g.nodes.get(id)?.label ?? id;
  const scenes = scenesName(uc);
  const lines = [
    `# ${uc.id} ${uc.name} — ロバストネス図`, "",
    `生成元: \`${source}\`（controller: \`${uc.controller ?? "なし"}\` → \`${scenes ?? "なし"}\`）`, "",
    LEGEND, "",
    ...(format === "plantuml" ? ["```plantuml", plantuml(g, source), "```", ""] : ["```mermaid", mermaid(g), "```", ""]),
    "## goals 一覧（テストはルートごと）", "",
    "| ID | 分岐の条件 | ゴール | 行き着く先 |", "|---|---|---|---|",
  ];
  // ゴール（図には描かない）: 分岐ごと。goals がなければ basics も
  for (const f of uc.flows) {
    if (f.kind === "basic" && m.hasGoals) continue;
    const lastText = f.steps.at(-1)?.text;
    if (!lastText) continue;
    const goal = f.kind === "basic" || !f.condition ? lastText : `${f.condition}_${lastText}`;
    const route: string[] = [];
    for (const s of f.steps) for (const id of m.expanded(s) ?? []) if (route.at(-1) !== label(id)) route.push(label(id));
    lines.push(`| ${f.id} | ${f.condition ?? "—"} | ${goal} | ${route.join(" → ")} |`);
  }

  lines.push("", "## 接続の一覧", "", "| 接続（矢印の向き） | 種類 | ラベル | 線 |", "|---|---|---|---|");
  for (const key of g.edgeOrder) {
    const e = g.edges.get(key)!;
    const [x, y] = e.first;
    const arrow = isEntityEdge(g, x, y) ? `${label(x)} ― ${label(y)}（矢印なし）` : `${label(x)} ${e.dirs.size === 2 ? "↔" : "→"} ${label(y)}`;
    const kinds = `${TYPE_NAME[g.nodes.get(x)!.type]}–${TYPE_NAME[g.nodes.get(y)!.type]}`;
    lines.push(`| ${arrow} | ${kinds} | ${e.labels.join(" / ") || "—"} | ${e.basic ? "実線" : "破線"} |`);
  }
  for (const r of g.rejoins) lines.push(`| ${label(r.from)} → ${label(r.to)} | 合流（rejoin） | — | 破線 |`);

  lines.push("", "## 展開後の path（yaml がどう解釈されたか）", "",
    "自分の ID の自動補完、Entity のつなぎ方などを適用した結果。書いた意図と違えば yaml を直す。", "",
    "| ステップ | 書いた path | 展開後 | 図の線 |", "|---|---|---|---|");
  const fmtPath = (p: string[]) => `\`[${p.join(", ")}]\``;
  for (const f of uc.flows) for (const s of f.steps) {
    const tag = f.kind === "basic" ? "" : `${f.id} / `;
    if (!s.path) { lines.push(`| ${tag}${s.id} | （省略） | — | 図に出ない |`); continue; }
    const expanded = m.expanded(s)!;
    const lineText = (g.stepPairs.get(s) ?? [])
      .map(([x, y]) => `${x} ${m.elements.get(x)?.kind === "entity" || m.elements.get(y)?.kind === "entity" ? "—" : "→"} ${y}`)
      .join("<br>") || "（線なし）";
    lines.push(`| ${tag}${s.id} | ${fmtPath(s.path)} | ${expanded.length === s.path.length ? "同じ" : fmtPath(expanded) + "（自分の ID を補完）"} | ${lineText} |`);
  }

  lines.push("", "## Validator の結果（入力チェック）", "");
  const ds = diagnostics ?? validateUseCase(project, uc);
  if (!ds.length) lines.push("- 入力の誤りなし");
  for (const d of ds) lines.push(`- ${d.severity}: ${formatDiagnostic({ ...d, ucId: undefined, file: "" })}`);
  return lines.join("\n") + "\n";
}
