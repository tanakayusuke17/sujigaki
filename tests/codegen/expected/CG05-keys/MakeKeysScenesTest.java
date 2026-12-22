// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG05-keys.yaml — UC-005 キーを作る（controller: makeKeys）
package com.example.app;

import com.example.app.scenes.MakeKeysScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-005 キーを作る")
class MakeKeysScenesTest {
  @Test
  @Goal(MakeKeysScenes.Tests.一覧がある場合_システムは一覧_画面を表示する)
  @DisplayName("一覧がある場合_システムは一覧_画面を表示する")
  void 一覧がある場合_システムは一覧_画面を表示する() {}

  @Test
  @Goal(MakeKeysScenes.Tests.システムはエラーを表示する)
  @DisplayName("システムはエラーを表示する")
  void システムはエラーを表示する() {}

  @Test
  @Goal(MakeKeysScenes.Tests.システムはエラーを表示する_G3_1)
  @DisplayName("システムはエラーを表示する_G3_1")
  void システムはエラーを表示する_G3_1() {}
}
