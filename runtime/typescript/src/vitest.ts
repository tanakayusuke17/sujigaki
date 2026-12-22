// @sujigaki/runtime/vitest — goal 名を Scenes 型で縛った Vitest 用ヘルパー（設計書 §5.3）
import { test } from "vitest";
import type { GoalName, ScenesShape } from "./index";

type TestFn = () => void | Promise<void>;

/**
 * const s = scenes<LoginScenes>();
 * s.it("〜", () => { ... });     // 名前が LoginScenes の goals / alternatives の key でなければ型エラー
 * s.it.todo("〜");               // 未実装のテスト
 * （s.goal は s.it の別名）
 */
export function scenes<S extends ScenesShape>() {
  const it = Object.assign(
    (name: GoalName<S>, fn: TestFn) => test(name, fn),
    { todo: (name: GoalName<S>) => test.todo(name) },
  );
  return { it, goal: it };
}
