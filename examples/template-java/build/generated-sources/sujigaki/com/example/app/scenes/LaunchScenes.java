// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: scenarios/usecases/UC-001-template.yaml — UC-001 アプリを起動する（controller: Launch）
package com.example.app.scenes;

/** UC-001 アプリを起動する */
public interface LaunchScenes {
  interface Basics {
    void ユーザはアプリを起動する();
    void アプリはスプラッシュ画面を表示する();
    void 起動を検知する();
    void UDIDがあるか確認する();
  }

  interface Alternatives {
    void 初回起動の場合_何もしない();
    void 二回目以降の起動の場合_状態を変化する();
    void udidなし_udidを取得する();
    void udidが取得できた場合_アプリはUDIDを保存する();
  }

  interface Goals {
    void udidがある場合_不正アプリを使用しているか確認する();
    void 通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する();
    void 予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する();
    void その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す();
  }

  final class Tests {
    private Tests() {}

    public static final String 初回起動の場合_何もしない = "初回起動の場合_何もしない";
    public static final String 二回目以降の起動の場合_状態を変化する = "二回目以降の起動の場合_状態を変化する";
    public static final String udidなし_udidを取得する = "udidなし_udidを取得する";
    public static final String udidが取得できた場合_アプリはUDIDを保存する = "udidが取得できた場合_アプリはUDIDを保存する";
    public static final String udidがある場合_不正アプリを使用しているか確認する = "udidがある場合_不正アプリを使用しているか確認する";
    public static final String 通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する = "通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する";
    public static final String 予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する = "予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する";
    public static final String その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す = "その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す";
  }
}
