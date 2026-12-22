// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG04-branch-not-linked.yaml — UC-004 注文一覧を見る（線なし）（controller: viewOrdersNotLinked）
import type { Empty } from "@sujigaki/runtime";
import type { Order } from "../../domain";

/** UC-004 注文一覧を見る（線なし） */
export type ViewOrdersNotLinkedScenes = {
  basics: {
    会員は注文一覧を開く: Empty;
    システムは注文を取得する: { 注文: Order };
    システムは注文一覧を表示する: Empty;
  };
  alternatives: {
    取得に失敗した場合_システムはリトライダイアログを表示する: Empty;
  };
  goals: {
    システムは注文一覧を表示する: Empty;
  };
};
