// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG06-unknown-source.yaml — UC-006 分岐元がわからない（controller: unknownSource）
package com.example.app.scenes;

/** UC-006 分岐元がわからない */
public interface UnknownSourceScenes {
  interface Basics {
    void 会員は画面を開く();
    void システムは一覧を取得する();
  }

  interface Alternatives {
    void 人の操作から分かれた場合_システムはエラーを表示する();
    void path_を書いていない場合_システムは再読み込みする();
    void 自分から分かれた場合_システムは確認する();
  }

  interface Goals {
    void 取得できた場合_システムは一覧を表示する();
  }

  final class Tests {
    private Tests() {}

    public static final String 人の操作から分かれた場合_システムはエラーを表示する = "人の操作から分かれた場合_システムはエラーを表示する";
    public static final String path_を書いていない場合_システムは再読み込みする = "path_を書いていない場合_システムは再読み込みする";
    public static final String 自分から分かれた場合_システムは確認する = "自分から分かれた場合_システムは確認する";
    public static final String 取得できた場合_システムは一覧を表示する = "取得できた場合_システムは一覧を表示する";
  }
}
