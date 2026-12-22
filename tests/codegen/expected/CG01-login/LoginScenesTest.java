// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: cases/CG01-login.yaml — UC-002 ログインする（controller: Login）
package com.example.app;

import com.example.app.scenes.LoginScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-002 ログインする")
class LoginScenesTest {
  @Test
  @Goal(LoginScenes.Tests.パスワードが一致した場合_システムはトップ画面を表示する)
  @DisplayName("パスワードが一致した場合_システムはトップ画面を表示する")
  void パスワードが一致した場合_システムはトップ画面を表示する() {}

  @Nested
  @DisplayName("パスワードが一致しない場合")
  class パスワードが一致しない場合 {
    @Test
    @Goal(LoginScenes.Tests.パスワードが一致した場合_システムはトップ画面を表示する)
    @DisplayName("パスワードが一致した場合_システムはトップ画面を表示する")
    void パスワードが一致した場合_システムはトップ画面を表示する() {}
  }
}
