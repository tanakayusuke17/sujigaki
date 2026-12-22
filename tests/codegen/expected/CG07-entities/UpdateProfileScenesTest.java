// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG07-entities.yaml — UC-007 プロフィールを更新する（controller: updateProfile）
package com.example.app;

import com.example.app.scenes.UpdateProfileScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-007 プロフィールを更新する")
class UpdateProfileScenesTest {
  @Test
  @Goal(UpdateProfileScenes.Tests.保存できた場合_システムはプロフィールを表示する)
  @DisplayName("保存できた場合_システムはプロフィールを表示する")
  void 保存できた場合_システムはプロフィールを表示する() {}
}
