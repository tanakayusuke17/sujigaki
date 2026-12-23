// Scenes の key（設計書 §5.2）。コード生成と Validator（R9）で共通。
import type { UseCaseModel } from "./model.js";
import type { Flow, FlowKind, Step } from "./types.js";

/** 識別子に使えない文字を _ に置き換える（§5.2） */
export const normalize = (t: string): string => t.replace(/[\s、。,.!?！？「」『』()（）\[\]{}<>:;'"`/\\|+*=^~#$%&@-]/g, "_");

export type GroupName = "basics" | "alternatives" | "goals";
export const GROUP_OF: Record<FlowKind, GroupName> = { basic: "basics", alt: "alternatives", goal: "goals" };

export interface KeyedStep {
  key: string;
  step: Step;
  flow: Flow;
  /** 同じグループで key が重複したので、末尾にステップ ID を付けた（R9） */
  deduped: boolean;
}

/** ステップの key: basics は text、分岐は condition_text（condition が空なら text だけ） */
export function stepKey(flow: Flow, step: Step): string {
  const text = step.text ?? step.id;
  if (flow.kind === "basic") return normalize(text);
  return normalize(flow.condition ? `${flow.condition}_${text}` : text);
}

/** グループごとの key。並びは basics → alternates → goals、各フローはステップの順 */
export function groupKeys(m: UseCaseModel): Record<GroupName, KeyedStep[]> {
  const groups: Record<GroupName, KeyedStep[]> = { basics: [], alternatives: [], goals: [] };
  for (const f of m.uc.flows) for (const s of f.steps) {
    const list = groups[GROUP_OF[f.kind]];
    let key = stepKey(f, s);
    const deduped = list.some((x) => x.key === key);
    if (deduped) key = `${key}_${normalize(s.id)}`;
    list.push({ key, step: s, flow: f, deduped });
  }
  return groups;
}
