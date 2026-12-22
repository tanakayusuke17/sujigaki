// このファイルは suji gen test が生成した雛形（初回のみ生成・コミットする。以降は手で書き足す）
// 生成元: scenarios/usecases/UC-000-template.yaml — UC-000 サービス一覧画面を開く（controller: openServiceListView）
package com.example.app;

import com.example.app.scenes.OpenServiceListViewScenes;
import io.sujigaki.Goal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

@DisplayName("UC-000 サービス一覧画面を開く")
class OpenServiceListViewScenesTest {
  @Test
  @Goal(OpenServiceListViewScenes.Tests.サービス情報の取得に成功した場合_フロントはサービス一覧を表示する)
  @DisplayName("サービス情報の取得に成功した場合_フロントはサービス一覧を表示する")
  void サービス情報の取得に成功した場合_フロントはサービス一覧を表示する() {}

  @Test
  @Goal(OpenServiceListViewScenes.Tests.サービス情報の取得に失敗した場合_フロントはエラーを表示する)
  @DisplayName("サービス情報の取得に失敗した場合_フロントはエラーを表示する")
  void サービス情報の取得に失敗した場合_フロントはエラーを表示する() {}
}
