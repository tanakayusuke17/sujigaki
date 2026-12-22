// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG03-no-goals.yaml — UC-003 注文一覧を見る（controller: viewOrders）
package com.example.app;

import com.example.app.scenes.ViewOrdersScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-003 注文一覧を見る")
class ViewOrdersScenesTest {
  @Test
  @Goal(ViewOrdersScenes.Tests.システムは注文一覧を表示する)
  @DisplayName("システムは注文一覧を表示する")
  void システムは注文一覧を表示する() {}

  @Nested
  @DisplayName("取得に失敗した場合")
  class 取得に失敗した場合 {
    @Test
    @Goal(ViewOrdersScenes.Tests.システムは注文一覧を表示する)
    @DisplayName("システムは注文一覧を表示する")
    void システムは注文一覧を表示する() {}
  }
}
