// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG05-keys.yaml — UC-005 キーを作る（controller: makeKeys）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { MakeKeysScenes } from "../src/generated/scenes/MakeKeysScenes";

const s = scenes<MakeKeysScenes>();

describe("UC-005 キーを作る", () => {
  s.it("一覧がある場合_システムは一覧_画面を表示する", () => {});

  s.it("システムはエラーを表示する", () => {});

  s.it("システムはエラーを表示する_G3_1", () => {});
});
