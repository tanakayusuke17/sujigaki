// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG05-keys.yaml — UC-005 キーを作る（controller: makeKeys）
import type { Empty } from "@sujigaki/runtime";

/** UC-005 キーを作る */
export type MakeKeysScenes = {
  basics: {
    会員は画面を開く_: Empty;
    システムは_全件の_一覧を取得する: Empty;
    会員は画面を開く__B3: Empty;
  };
  alternatives: {
  };
  goals: {
    一覧がある場合_システムは一覧を並べ替える: Empty;
    一覧がある場合_システムは一覧_画面を表示する: Empty;
    システムはエラーを表示する: Empty;
    システムはエラーを表示する_G3_1: Empty;
  };
};
