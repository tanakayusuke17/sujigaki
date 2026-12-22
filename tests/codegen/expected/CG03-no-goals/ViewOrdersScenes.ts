// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG03-no-goals.yaml — UC-003 注文一覧を見る（controller: viewOrders）
import type { Empty } from "@sujigaki/runtime";
import type { Order } from "../../domain";

/** UC-003 注文一覧を見る */
export type ViewOrdersScenes = {
  basics: {
    会員は注文一覧を開く: Empty;
    システムは注文を取得する: { 注文: Order };
    システムは注文一覧を表示する: Empty;
  };
  alternatives: {
    取得に失敗した場合_システムはリトライダイアログを表示する: Empty;
    取得に失敗した場合_会員はリトライを押す: Empty;
  };
  goals: {
    システムは注文一覧を表示する: Empty;
  };
};
