// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG06-unknown-source.yaml — UC-006 分岐元がわからない（controller: unknownSource）
package com.example.app;

import com.example.app.scenes.UnknownSourceScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-006 分岐元がわからない")
class UnknownSourceScenesTest {
  @Test
  @Goal(UnknownSourceScenes.Tests.取得できた場合_システムは一覧を表示する)
  @DisplayName("取得できた場合_システムは一覧を表示する")
  void 取得できた場合_システムは一覧を表示する() {}
}
