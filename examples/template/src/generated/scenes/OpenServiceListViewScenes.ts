// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: scenarios/usecases/UC-000-template.yaml — UC-000 サービス一覧画面を開く（controller: openServiceListView）
import type { Empty } from "@sujigaki/runtime";
import type { ServiceData, UserData } from "../../domain";

/** UC-000 サービス一覧画面を開く */
export type OpenServiceListViewScenes = {
  basics: {
    ユーザーはサービス一覧画面を開く: Empty;
    フロントはサービス情報を取得する: { サービス情報: ServiceData; ユーザー情報: UserData };
  };
  alternatives: {
  };
  goals: {
    サービス情報の取得に成功した場合_フロントはサービス一覧を表示する: Empty;
    サービス情報の取得に失敗した場合_フロントはエラーを表示する: Empty;
  };
};
