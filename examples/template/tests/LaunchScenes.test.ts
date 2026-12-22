// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: scenarios/usecases/UC-001-template.yaml — UC-001 アプリを起動する（controller: Launch）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { LaunchScenes } from "../src/generated/scenes/LaunchScenes";

const s = scenes<LaunchScenes>();

describe("UC-001 アプリを起動する", () => {
  describe("初回起動の場合", () => {
    s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});

    describe("udidなし", () => {
      s.it("通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する", () => {});

      describe("udidが取得できた場合", () => {
        s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});
      });
    });

    describe("udidなし", () => {
      s.it("予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する", () => {});
    });

    describe("udidなし", () => {
      s.it("その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す", () => {});
    });
  });

  describe("二回目以降の起動の場合", () => {
    s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});

    describe("udidなし", () => {
      s.it("通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する", () => {});

      describe("udidが取得できた場合", () => {
        s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});
      });
    });

    describe("udidなし", () => {
      s.it("予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する", () => {});
    });

    describe("udidなし", () => {
      s.it("その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す", () => {});
    });
  });
});
