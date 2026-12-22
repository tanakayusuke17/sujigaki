// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: scenarios/usecases/UC-000-template.yaml — UC-000 サービス一覧画面を開く（controller: openServiceListView）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { OpenServiceListViewScenes } from "../src/generated/scenes/OpenServiceListViewScenes";

const s = scenes<OpenServiceListViewScenes>();

describe("UC-000 サービス一覧画面を開く", () => {
  s.it("サービス情報の取得に成功した場合_フロントはサービス一覧を表示する", () => {});

  s.it("サービス情報の取得に失敗した場合_フロントはエラーを表示する", () => {});
});
