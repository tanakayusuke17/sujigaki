// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: scenarios/usecases/UC-001-template.yaml — UC-001 アプリを起動する（controller: Launch）
package com.example.app;

import com.example.app.scenes.LaunchScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-001 アプリを起動する")
class LaunchScenesTest {
  @Nested
  @DisplayName("初回起動の場合")
  class 初回起動の場合 {
    @Test
    @Goal(LaunchScenes.Tests.udidがある場合_不正アプリを使用しているか確認する)
    @DisplayName("udidがある場合_不正アプリを使用しているか確認する")
    void udidがある場合_不正アプリを使用しているか確認する() {}

    @Nested
    @DisplayName("udidなし")
    class udidなし_1 {
      @Test
      @Goal(LaunchScenes.Tests.通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する)
      @DisplayName("通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する")
      void 通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する() {}

      @Nested
      @DisplayName("udidが取得できた場合")
      class udidが取得できた場合 {
        @Test
        @Goal(LaunchScenes.Tests.udidがある場合_不正アプリを使用しているか確認する)
        @DisplayName("udidがある場合_不正アプリを使用しているか確認する")
        void udidがある場合_不正アプリを使用しているか確認する() {}
      }
    }

    @Nested
    @DisplayName("udidなし")
    class udidなし_2 {
      @Test
      @Goal(LaunchScenes.Tests.予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する)
      @DisplayName("予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する")
      void 予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する() {}
    }

    @Nested
    @DisplayName("udidなし")
    class udidなし_3 {
      @Test
      @Goal(LaunchScenes.Tests.その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す)
      @DisplayName("その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す")
      void その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す() {}
    }
  }

  @Nested
  @DisplayName("二回目以降の起動の場合")
  class 二回目以降の起動の場合 {
    @Test
    @Goal(LaunchScenes.Tests.udidがある場合_不正アプリを使用しているか確認する)
    @DisplayName("udidがある場合_不正アプリを使用しているか確認する")
    void udidがある場合_不正アプリを使用しているか確認する() {}

    @Nested
    @DisplayName("udidなし")
    class udidなし_1 {
      @Test
      @Goal(LaunchScenes.Tests.通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する)
      @DisplayName("通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する")
      void 通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する() {}

      @Nested
      @DisplayName("udidが取得できた場合")
      class udidが取得できた場合 {
        @Test
        @Goal(LaunchScenes.Tests.udidがある場合_不正アプリを使用しているか確認する)
        @DisplayName("udidがある場合_不正アプリを使用しているか確認する")
        void udidがある場合_不正アプリを使用しているか確認する() {}
      }
    }

    @Nested
    @DisplayName("udidなし")
    class udidなし_2 {
      @Test
      @Goal(LaunchScenes.Tests.予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する)
      @DisplayName("予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する")
      void 予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する() {}
    }

    @Nested
    @DisplayName("udidなし")
    class udidなし_3 {
      @Test
      @Goal(LaunchScenes.Tests.その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す)
      @DisplayName("その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す")
      void その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す() {}
    }
  }
}
