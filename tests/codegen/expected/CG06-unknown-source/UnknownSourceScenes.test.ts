// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG06-unknown-source.yaml — UC-006 分岐元がわからない（controller: unknownSource）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { UnknownSourceScenes } from "../src/generated/scenes/UnknownSourceScenes";

const s = scenes<UnknownSourceScenes>();

describe("UC-006 分岐元がわからない", () => {
  s.it("取得できた場合_システムは一覧を表示する", () => {});
});
