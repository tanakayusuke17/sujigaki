// ロバストネス図のノードと線を決める（設計書 §5.1「生成の手順」）。書き出し（Mermaid / PlantUML）とは分けておく。
import type { UseCaseModel } from "../../ir/model.js";
import type { ElementKind, Flow, Step } from "../../ir/types.js";

export type NodeType = ElementKind | "unknown";

export interface DiagramNode {
  type: NodeType;
  label: string;
  /** path に最初に出てきた順 */
  order: number;
}

export interface DiagramEdge {
  /** 最初に出てきた向き（Entity との線はこの向きで書く） */
  first: [string, string];
  /** 使われた向き（x>y）。2 つなら両向き */
  dirs: Set<string>;
  /** basics の線か（実線）。分岐の線は破線 */
  basic: boolean;
  labels: string[];
}

export interface Diagram {
  model: UseCaseModel;
  nodes: Map<string, DiagramNode>;
  edges: Map<string, DiagramEdge>;
  /** 線の並び（手順 2 で最初に出てきた順） */
  edgeOrder: string[];
  /** 合流（rejoin）の線 */
  rejoins: { from: string; to: string }[];
  /** ステップ → 図の線（md の「展開後の path」用） */
  stepPairs: Map<Step, [string, string][]>;
}

export function buildDiagram(m: UseCaseModel): Diagram {
  const { uc } = m;
  const kindOf = (id: string) => m.elements.get(id)?.kind;
  const isEntity = (id: string) => kindOf(id) === "entity";

  // ノードの候補（path に出てくる要素。未定義の ID は unknown として描く）
  const nodes = new Map<string, DiagramNode>();
  let order = 0;
  const addNode = (id: string, type: NodeType, label: string) => { if (!nodes.has(id)) nodes.set(id, { type, label, order: order++ }); };
  for (const f of uc.flows) for (const s of f.steps) {
    for (const id of m.expanded(s) ?? []) {
      const el = m.elements.get(id);
      const step = m.stepById.get(id);
      if (el) addNode(id, el.kind, el.label);
      else if (step?.control) addNode(id, "control", step.text ?? step.id);
      else addNode(id, "unknown", id);
    }
  }

  // 手順 2・3: 線とラベル
  const edges = new Map<string, DiagramEdge>();
  const edgeOrder: string[] = [];
  const stepPairs = new Map<Step, [string, string][]>();
  for (const f of uc.flows) {
    let conditionPlaced = f.kind === "basic";
    for (const s of f.steps) {
      const p = m.expanded(s);
      if (!p) continue;
      // path を線のペアに分ける: Entity はつなぎの列から外し、直前の Entity でない要素につなぐ
      // （先頭に並んだ Entity は、最初に出てくる Entity でない要素につなぐ）
      //   [B2, ServiceData, UserData]  → B2—ServiceData, B2—UserData
      //   [B2, ExampleData, B3, Screen] → B2—ExampleData, B2→B3, B3→Screen
      const pairs: [string, string][] = [];
      let prev: string | null = null;
      const pending: string[] = [];
      for (const id of p) {
        if (isEntity(id)) { if (prev) pairs.push([prev, id]); else pending.push(id); continue; }
        if (prev) pairs.push([prev, id]);
        else for (const ent of pending) pairs.push([id, ent]);
        prev = id;
      }
      stepPairs.set(s, pairs);
      for (const [x, y] of pairs) {
        const undirected = isEntity(x) || isEntity(y);
        // 線はフローごと・向きごと（違うフロー、逆向きの線はまとめない。Entity との線だけ向きを問わない）
        const key = `${f.id}:${undirected ? [x, y].sort().join("|") : `${x}>${y}`}`;
        let e = edges.get(key);
        if (!e) { e = { first: [x, y], dirs: new Set(), basic: false, labels: [] }; edges.set(key, e); edgeOrder.push(key); }
        e.dirs.add(`${x}>${y}`);
        if (f.kind === "basic") e.basic = true;
        let label: string | undefined;
        if (!conditionPlaced) { label = f.condition; conditionPlaced = true; }   // 分岐の最初の線 = condition
        else if (f.kind === "basic" && !s.control) label = s.text;              // 基本フローの人の操作 = text
        if (label && !e.labels.includes(label)) e.labels.push(label);
      }
    }
  }

  // 重複した線の整理: 同じ 2 ノード・同じ向き（Entity との線は向きを問わない）の線が複数のフローにあるときは、
  // ラベルのある線を残し、ラベルのない線を消す。全部ラベルなしなら最初の 1 本だけ残す。ラベルのある線同士はどちらも残す
  const groups = new Map<string, string[]>();
  for (const key of edgeOrder) {
    const [x, y] = edges.get(key)!.first;
    const gk = isEntity(x) || isEntity(y) ? [x, y].sort().join("|") : `${x}>${y}`;
    groups.set(gk, [...(groups.get(gk) ?? []), key]);
  }
  const drop = new Set<string>();
  for (const keys of groups.values()) {
    if (keys.length < 2) continue;
    const labeled = keys.filter((k) => edges.get(k)!.labels.length);
    const keep = new Set(labeled.length ? labeled : [keys[0]!]);
    for (const k of keys) if (!keep.has(k)) drop.add(k);
  }
  for (let i = edgeOrder.length - 1; i >= 0; i--) if (drop.has(edgeOrder[i]!)) { edges.delete(edgeOrder[i]!); edgeOrder.splice(i, 1); }

  // 手順 4: 合流。フローの終点 → 戻り先
  const flowEnd = (f: Flow): string | null => {
    const last = f.steps.filter((s) => m.expanded(s)?.length).at(-1);
    if (!last) return null;
    return last.control ? last.id : m.expanded(last)!.at(-1)!;
  };
  const rejoinTarget = (s: Step | undefined): string | null => {
    const p = s && m.expanded(s);
    if (!s || !p?.length) return null;
    if (s.control) return s.id;
    return p.find((id) => kindOf(id) === "boundary") ?? p[0]!;
  };
  const rejoins: { from: string; to: string }[] = [];
  for (const f of uc.flows.filter((f) => f.rejoin)) {
    const from = flowEnd(f), to = rejoinTarget(m.stepById.get(f.rejoin!));
    // 同じ向きの線が path ですでにあれば引かない（同じ矢印が 2 本になるため）
    const exists = edgeOrder.some((k) => { const [x, y] = edges.get(k)!.first; return x === from && y === to; });
    if (from && to && from !== to && !exists) rejoins.push({ from, to });
  }

  // 手順 5: 描くノードを決める（線・合流の端になった要素だけ）
  const used = new Set<string>();
  for (const key of edgeOrder) edges.get(key)!.first.forEach((n) => used.add(n));
  for (const r of rejoins) { used.add(r.from); used.add(r.to); }
  for (const id of [...nodes.keys()]) if (!used.has(id)) nodes.delete(id);

  return { model: m, nodes, edges, edgeOrder, rejoins, stepPairs };
}

export const isEntityEdge = (g: Diagram, x: string, y: string) => g.nodes.get(x)?.type === "entity" || g.nodes.get(y)?.type === "entity";
