// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG07-entities.yaml — UC-007 プロフィールを更新する（controller: updateProfile）
package com.example.app.scenes;

import com.example.app.domain.Account;
import com.example.app.domain.MemberProfile;
import com.example.app.domain.AuditLog;

/** UC-007 プロフィールを更新する */
public interface UpdateProfileScenes {
  interface Basics {
    void 会員はプロフィールを入力して保存を押す();
    void システムはプロフィールを保存する(Account アカウント, MemberProfile プロフィール, AuditLog 操作ログ);
    void 会員は保存した内容を確かめる(MemberProfile プロフィール);
  }

  interface Alternatives {
  }

  interface Goals {
    void 保存できた場合_システムはプロフィールを表示する(MemberProfile プロフィール);
  }

  final class Tests {
    private Tests() {}

    public static final String 保存できた場合_システムはプロフィールを表示する = "保存できた場合_システムはプロフィールを表示する";
  }
}
