// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG07-entities.yaml — UC-007 プロフィールを更新する（controller: updateProfile）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { UpdateProfileScenes } from "../src/generated/scenes/UpdateProfileScenes";

const s = scenes<UpdateProfileScenes>();

describe("UC-007 プロフィールを更新する", () => {
  s.it("保存できた場合_システムはプロフィールを表示する", () => {});
});
