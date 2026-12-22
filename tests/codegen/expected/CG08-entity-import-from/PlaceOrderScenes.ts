// このファイルは suji gen code が生成した（毎回上書き・コミットしない）
// 生成元: cases/CG08-entity-import-from.yaml — UC-008 注文を確定する（controller: placeOrder）
import type { Empty } from "@sujigaki/runtime";
import type { Cart, Coupon } from "@acme/shop";
import type { InvoiceRecord } from "../../billing";

/** UC-008 注文を確定する */
export type PlaceOrderScenes = {
  basics: {
    会員は確定ボタンを押す: Empty;
    システムは注文を確定する: { カート: Cart; クーポン: Coupon; 注文: Order };
  };
  alternatives: {
  };
  goals: {
    確定できた場合_システムは請求書を発行する: { 請求書: InvoiceRecord };
  };
};
