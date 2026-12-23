// ユースケース 1 つ分の解釈（図・コード生成・Validator で共通）。
// 分岐元の決め方（§3.2）と path の展開（§5.1 手順 1）はここだけで決める。
import type { Element, Flow, Project, Step, UseCase } from "./types.js";

export interface UseCaseModel {
  uc: UseCase;
  /** この UC から見える要素（カタログ ＋ ローカル。同じ ID はローカルが優先） */
  elements: Map<string, Element>;
  stepById: Map<string, Step>;
  /** ステップ ID → そのステップがあるフロー */
  flowOf: Map<string, Flow>;
  /** ステップ → そのステップがあるフロー（ID が重複していても引ける） */
  flowOfStep: Map<Step, Flow>;
  hasGoals: boolean;
  /** 分岐元のステップ ID。わからなければ null（R4） */
  branchSource(flow: Flow): string | null;
  /** 展開後の path。path を省略したステップは null */
  expanded(step: Step): string[] | null;
}

export function modelOf(project: Project, uc: UseCase): UseCaseModel {
  const elements = new Map<string, Element>();
  for (const e of project.catalog) elements.set(e.id, e);
  for (const e of uc.elements) elements.set(e.id, e);

  const stepById = new Map<string, Step>();
  const flowOf = new Map<string, Flow>();
  const flowOfStep = new Map<Step, Flow>();   // ID が重複していても（R14）、ステップ自身のフローを引けるように
  for (const f of uc.flows) for (const s of f.steps) { stepById.set(s.id, s); flowOf.set(s.id, f); flowOfStep.set(s, f); }

  // 分岐元: 分岐の最初のステップの、書いた path の先頭。ほかのフローの control ステップでなければ「わからない」
  const branchSource = (f: Flow): string | null => {
    const head = f.steps[0]?.path?.[0];
    if (head === undefined) return null;
    return stepById.get(head)?.control && flowOf.get(head) !== f ? head : null;
  };

  // path の展開: control で自分の ID がなければ補う。分岐の最初のステップは分岐元のすぐ後ろ、それ以外は先頭
  const cache = new Map<Step, string[] | null>();
  const expanded = (s: Step): string[] | null => {
    if (cache.has(s)) return cache.get(s)!;
    const f = flowOfStep.get(s);
    let p: string[] | null = null;
    if (s.path) {
      p = [...s.path];
      if (s.control && !p.includes(s.id)) {
        if (f && f.kind !== "basic" && s === f.steps[0] && branchSource(f)) p.splice(1, 0, s.id);
        else p.unshift(s.id);
      }
    }
    cache.set(s, p);
    return p;
  };

  return { uc, elements, stepById, flowOf, flowOfStep, hasGoals: uc.flows.some((f) => f.kind === "goal"), branchSource, expanded };
}

/** controller から Scenes 型の名前を作る（先頭を大文字にして Scenes を付ける。§5.2）。controller がなければ null */
export function scenesName(uc: UseCase): string | null {
  const c = uc.controller;
  return c ? c[0]!.toUpperCase() + c.slice(1) + "Scenes" : null;
}
