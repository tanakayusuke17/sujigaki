// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG05-keys.yaml — UC-005 キーを作る（controller: makeKeys）
package com.example.app.scenes;

/** UC-005 キーを作る */
public interface MakeKeysScenes {
  interface Basics {
    void 会員は画面を開く_();
    void システムは_全件の_一覧を取得する();
    void 会員は画面を開く__B3();
  }

  interface Alternatives {
  }

  interface Goals {
    void 一覧がある場合_システムは一覧を並べ替える();
    void 一覧がある場合_システムは一覧_画面を表示する();
    void システムはエラーを表示する();
    void システムはエラーを表示する_G3_1();
  }

  final class Tests {
    private Tests() {}

    public static final String 一覧がある場合_システムは一覧を並べ替える = "一覧がある場合_システムは一覧を並べ替える";
    public static final String 一覧がある場合_システムは一覧_画面を表示する = "一覧がある場合_システムは一覧_画面を表示する";
    public static final String システムはエラーを表示する = "システムはエラーを表示する";
    public static final String システムはエラーを表示する_G3_1 = "システムはエラーを表示する_G3_1";
  }
}
