// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG03-no-goals.yaml — UC-003 注文一覧を見る（controller: viewOrders）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { ViewOrdersScenes } from "../src/generated/scenes/ViewOrdersScenes";

const s = scenes<ViewOrdersScenes>();

describe("UC-003 注文一覧を見る", () => {
  s.it("システムは注文一覧を表示する", () => {});

  describe("取得に失敗した場合", () => {
    s.it("システムは注文一覧を表示する", () => {});
  });
});
