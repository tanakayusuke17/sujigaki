// sujigaki-runtime — テストと Scenes 型の名前を結び付けるアノテーション（設計書 §5.3）
package io.sujigaki;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * テストが確かめる結末の名前。値には生成された Scenes 型の Tests 定数を使う。
 * <pre>@Goal(LaunchScenes.Tests.udidなし_udidを取得する)</pre>
 * yaml が変わって名前がなくなると、定数がなくなるのでコンパイルエラーになる。
 * （Phase 2: このアノテーションを読んで、テストのない名前を報告する予定）
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target(ElementType.METHOD)
public @interface Goal {
  String value();
}
