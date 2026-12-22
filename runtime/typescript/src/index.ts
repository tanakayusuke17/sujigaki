// @sujigaki/runtime — 生成コードが使う最小のランタイム（設計書 §5.2 / §5.3）

/** 引数のないステップ（path にエンティティがない） */
export type Empty = Record<string, never>;

/** Scenes 型の形（basics / alternatives / goals × 名前付きの項目 × 引数） */
export type ScenesShape = {
  basics: Record<string, unknown>;
  alternatives: Record<string, unknown>;
  goals: Record<string, unknown>;
};

/**
 * テストで参照できる名前（1 つ 1 テスト）: goals と alternatives の key（どちらも「condition_text」）
 * basics は分岐前の共通の手順なので、テストの名前にはしない
 */
export type GoalName<S extends ScenesShape> = Extract<keyof S["goals"] | keyof S["alternatives"], string>;
