// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG01-login.yaml — UC-002 ログインする（controller: Login）
import type { Empty } from "@sujigaki/runtime";
import type { Account } from "../../domain";

/** UC-002 ログインする */
export type LoginScenes = {
  basics: {
    会員はログイン画面でIDとパスワードを入力し_ログインボタンを押す: Empty;
    システムはアカウントを検索し_パスワードを照合する: { アカウント: Account };
  };
  alternatives: {
    パスワードが一致しない場合_システムはエラーメッセージを表示する: Empty;
  };
  goals: {
    パスワードが一致した場合_システムはトップ画面を表示する: Empty;
  };
};
