// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG03-no-goals.yaml — UC-003 注文一覧を見る（controller: viewOrders）
package com.example.app.scenes;

import com.example.app.domain.Order;

/** UC-003 注文一覧を見る */
public interface ViewOrdersScenes {
  interface Basics {
    void 会員は注文一覧を開く();
    void システムは注文を取得する(Order 注文);
    void システムは注文一覧を表示する();
  }

  interface Alternatives {
    void 取得に失敗した場合_システムはリトライダイアログを表示する();
    void 取得に失敗した場合_会員はリトライを押す();
  }

  interface Goals {
    void システムは注文一覧を表示する();
  }

  final class Tests {
    private Tests() {}

    public static final String 取得に失敗した場合_システムはリトライダイアログを表示する = "取得に失敗した場合_システムはリトライダイアログを表示する";
    public static final String 取得に失敗した場合_会員はリトライを押す = "取得に失敗した場合_会員はリトライを押す";
    public static final String システムは注文一覧を表示する = "システムは注文一覧を表示する";
  }
}
