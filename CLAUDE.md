# Sujigaki
ユースケースの筋書き（scenario.yaml）から、ロバストネス図・Scenes 型（TS / Java）・テスト雛形（Vitest / JUnit 5）を生成する CLI ＋ 小さなランタイム。
「ユースケースシナリオ版 OpenAPI」。CLI 名は `suji`。設計の正は `docs/design.md`。
## 現状
- 本体（`src/` の Parser・Validator・CLI）は**まだない**。
- 生成ルールは参照実装 2 本とゴールデンテストで固めてある。次の作業はそれを本体に移すこと（design.md §10 の M2）。
- JSON Schema（M1）は完成済み。
## 構成
| パス | 内容 |
|---|---|
| docs/design.md | 設計書。ルール・経緯・マイルストーン（§10）・公開の手順（§12） |
| schema/0.1/ | JSON Schema（usecase / elements / root / config）。§3.5 |
| src/generators/**/templates/*.eta | 生成テンプレート（Eta）。§5.5 |
| `runtime/typescript/`, runtime/java/ | `@sujigaki/runtime`（`scenes<S>()`・`Empty`）、`io.sujigaki.Goal` |
| tests/diagram/ | 図の参照実装 diagram-ref.mjs ＋ ゴールデンテスト（`cases/*.yaml` → `expected/*.mmd`） |
| tests/codegen/ | コード生成の参照実装 codegen-ref.mjs ＋ ゴールデンテスト |
| tests/schema/ | Schema のテスト（`valid/` は通る、`invalid/` は弾かれる） |
| examples/template/ | TS の例（scenarios/ は yaml の書き方のテンプレート） |
| examples/template-java/ | Java の例（入力は template の scenarios/） |
## コマンド
- npm test — 全テスト（図・コード生成・Schema のゴールデンテスト、例の tsc / vitest）
- npm run test:diagram / test:codegen / test:schema — 個別に
- node tests/diagram/diagram-ref.mjs --update catalog.yaml cases/*.yaml — 図の正解を作り直す（ルールを変えたときだけ）
- node tests/codegen/golden.mjs --update — コード生成の正解（expected/ と examples/ の生成物）を作り直す（ルールを変えたときだけ）
- 最初に npm install（依存は yaml / ajv / eta / typescript / vitest）
- 図を見る: node tests/diagram/diagram-ref.mjs --emit build/sujigaki/diagrams <カタログ> <UC の yaml> — UC-xxx.md だけを出す（VS Code で図を見るには拡張 bierner.markdown-mermaid）
## 約束事
- **回答は日本語で。**
- **ルールを変えたら docs/design.md も同じ変更で直す。** 設計書と実装を食い違わせない。
- **ゴールデンテストが落ちたら、本体を直す。** 正解（expected）を変えるのは、ルール自体を変えると決めたときだけ。`--update` したら差分を確認し、ユーザーに見せる。
- **生成するだけ。** Sujigaki は図・型・雛形を出すまで。調整は呼び出し元（テンプレートや生成後のコード）が行う。
- **入力の誤りでは生成を止めない。** 止めるのはコマンドの誤り（オプション違い・ファイルなし・yaml の構文エラー・設定の誤り）だけ。
- **Entity の型は生成しない。** アプリ側の型を import する（§5.2）。
- 廃止した項目: `branch_from`・`goal`・`fields`・〔戻る〕の文字。復活させない（経緯は design.md）。
- **公開（npm / Maven への publish、タグ）は必ずユーザーの確認を取ってから。**
- Java の例は JDK のある環境でビルドして確かめる（元の環境には JDK がなく、未コンパイル）。
## 進め方（この順で）
1. 読み直し: 「CLAUDE.md と docs/design.md を読んで理解し、npm test を実行。設計書と実装の食い違い・わかりにくい点を挙げて。まだ変更しない」
2. M2: 本体の土台（IR・Parser・Validator）を作り、`diagram-ref.mjs` → codegen-ref.mjs の順に本体へ移す。ゴールデンテストが本体の出力で通ること。ルールは変えない
3. M3: suji init / validate / diagram / gen code / gen test と設定ファイル。例を suji で生成し直す
4. M4: ランタイムの整備、`examples/template-java` を Gradle か Maven でビルドして JUnit まで通す
5. 公開の準備: design.md §12（名前の空きの再確認 → README・LICENSE・CHANGELOG・CONTRIBUTING・CI）。publish はユーザーの確認後