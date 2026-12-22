// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG01-login.yaml — UC-002 ログインする（controller: Login）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { LoginScenes } from "../src/generated/scenes/LoginScenes";

const s = scenes<LoginScenes>();

describe("UC-002 ログインする", () => {
  s.it("パスワードが一致した場合_システムはトップ画面を表示する", () => {});

  describe("パスワードが一致しない場合", () => {
    s.it("パスワードが一致した場合_システムはトップ画面を表示する", () => {});
  });
});
