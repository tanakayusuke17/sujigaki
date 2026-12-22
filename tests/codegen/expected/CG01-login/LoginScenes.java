// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG01-login.yaml — UC-002 ログインする（controller: Login）
package com.example.app.scenes;

import com.example.app.domain.Account;

/** UC-002 ログインする */
public interface LoginScenes {
  interface Basics {
    void 会員はログイン画面でIDとパスワードを入力し_ログインボタンを押す();
    void システムはアカウントを検索し_パスワードを照合する(Account アカウント);
  }

  interface Alternatives {
    void パスワードが一致しない場合_システムはエラーメッセージを表示する();
  }

  interface Goals {
    void パスワードが一致した場合_システムはトップ画面を表示する();
  }

  final class Tests {
    private Tests() {}

    public static final String パスワードが一致しない場合_システムはエラーメッセージを表示する = "パスワードが一致しない場合_システムはエラーメッセージを表示する";
    public static final String パスワードが一致した場合_システムはトップ画面を表示する = "パスワードが一致した場合_システムはトップ画面を表示する";
  }
}
