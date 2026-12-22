// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: scenarios/usecases/UC-001-template.yaml — UC-001 アプリを起動する（controller: Launch）
import type { Empty } from "@sujigaki/runtime";

/** UC-001 アプリを起動する */
export type LaunchScenes = {
  basics: {
    ユーザはアプリを起動する: Empty;
    アプリはスプラッシュ画面を表示する: Empty;
    起動を検知する: Empty;
    UDIDがあるか確認する: Empty;
  };
  alternatives: {
    初回起動の場合_何もしない: Empty;
    二回目以降の起動の場合_状態を変化する: Empty;
    udidなし_udidを取得する: Empty;
    udidが取得できた場合_アプリはUDIDを保存する: Empty;
  };
  goals: {
    udidがある場合_不正アプリを使用しているか確認する: Empty;
    通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する: Empty;
    予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する: Empty;
    その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す: Empty;
  };
};
