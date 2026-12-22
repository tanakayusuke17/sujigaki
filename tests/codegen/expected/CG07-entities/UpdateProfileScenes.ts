// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG07-entities.yaml — UC-007 プロフィールを更新する（controller: updateProfile）
import type { Empty } from "@sujigaki/runtime";
import type { Account, MemberProfile, AuditLog } from "../../domain";

/** UC-007 プロフィールを更新する */
export type UpdateProfileScenes = {
  basics: {
    会員はプロフィールを入力して保存を押す: Empty;
    システムはプロフィールを保存する: { アカウント: Account; プロフィール: MemberProfile; 操作ログ: AuditLog };
    会員は保存した内容を確かめる: { プロフィール: MemberProfile };
  };
  alternatives: {
  };
  goals: {
    保存できた場合_システムはプロフィールを表示する: { プロフィール: MemberProfile };
  };
};
