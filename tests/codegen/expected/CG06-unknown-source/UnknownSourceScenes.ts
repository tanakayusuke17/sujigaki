// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG06-unknown-source.yaml — UC-006 分岐元がわからない（controller: unknownSource）
import type { Empty } from "@sujigaki/runtime";

/** UC-006 分岐元がわからない */
export type UnknownSourceScenes = {
  basics: {
    会員は画面を開く: Empty;
    システムは一覧を取得する: Empty;
  };
  alternatives: {
    人の操作から分かれた場合_システムはエラーを表示する: Empty;
    path_を書いていない場合_システムは再読み込みする: Empty;
    自分から分かれた場合_システムは確認する: Empty;
  };
  goals: {
    取得できた場合_システムは一覧を表示する: Empty;
  };
};
