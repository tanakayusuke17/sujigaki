// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: scenarios/usecases/UC-000-template.yaml — UC-000 サービス一覧画面を開く（controller: openServiceListView）
package com.example.app.scenes;

import com.example.app.domain.ServiceData;
import com.example.app.domain.UserData;

/** UC-000 サービス一覧画面を開く */
public interface OpenServiceListViewScenes {
  interface Basics {
    void ユーザーはサービス一覧画面を開く();
    void フロントはサービス情報を取得する(ServiceData サービス情報, UserData ユーザー情報);
  }

  interface Alternatives {
  }

  interface Goals {
    void サービス情報の取得に成功した場合_フロントはサービス一覧を表示する();
    void サービス情報の取得に失敗した場合_フロントはエラーを表示する();
  }

  final class Tests {
    private Tests() {}

    public static final String サービス情報の取得に成功した場合_フロントはサービス一覧を表示する = "サービス情報の取得に成功した場合_フロントはサービス一覧を表示する";
    public static final String サービス情報の取得に失敗した場合_フロントはエラーを表示する = "サービス情報の取得に失敗した場合_フロントはエラーを表示する";
  }
}
