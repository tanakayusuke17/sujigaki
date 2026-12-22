// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG08-entity-import-from.yaml — UC-008 注文を確定する（controller: placeOrder）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { PlaceOrderScenes } from "../src/generated/scenes/PlaceOrderScenes";

const s = scenes<PlaceOrderScenes>();

describe("UC-008 注文を確定する", () => {
  s.it("確定できた場合_システムは請求書を発行する", () => {});
});
