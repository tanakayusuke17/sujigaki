# Sujigaki
ユースケースの筋書き（scenario.yaml）から、ロバストネス図・Scenes 型（TS / Java）・テスト雛形（Vitest / JUnit 5）を生成する CLI ＋ 小さなランタイム。
「ユースケースシナリオ版 OpenAPI」。CLI 名は `suji`。設計の正は `docs/design.md`。
進み具合（マイルストーン）は `docs/design.md` §10。
## 構成
| パス | 内容 |
|---|---|
| docs/design.md | 設計書。ルール・経緯・マイルストーン（§10）・公開の手順（§12） |
| schema/0.1/ | JSON Schema（usecase / elements / root / config）。§3.5 |
| src/ir/ | IR の型（types.ts）、UC ごとの解釈＝分岐元・path の展開（model.ts）、Scenes の key（keys.ts） |
| src/parser/ | yaml → IR。ディレクトリ・ルートファイル（`$ref` の glob）・単一ファイル。コマンドの誤りは InputError |
| src/validator/ | 入力チェック（R3・R4・R7・R8・R9・R13・R14）。§4 |
| src/generators/diagram/ | ロバストネス図（md）。§5.1 |
| src/generators/code/ | 生成用のデータ（context.ts）とテンプレートでの書き出し（render.ts）。§5.2〜5.5 |
| src/generators/**/templates/*.eta | 生成テンプレート（Eta）。§5.5 |
| src/cli.ts, src/cli/ | CLI（`suji`）。コマンド（main.ts）・validate / diagram / gen（generate.ts）・init・引数・差分。§6 |
| src/config.ts | 設定ファイル（sujigaki.config.yaml）の読み込み・Schema でのチェック・既定値。§6.2 |
| `runtime/typescript/`, runtime/java/ | `@sujigaki/runtime`（`scenes<S>()`・`Empty`）、`io.sujigaki.Goal` |
| tests/diagram/ | 図のゴールデンテスト（`cases/*.yaml` → `expected/*.mmd`） |
| tests/codegen/ | コード生成のゴールデンテスト（`cases/*.yaml` → `expected/<ケース>/`、examples の生成物） |
| tests/validator/ | Validator・Parser のゴールデンテスト（`cases/` → `expected/*.txt`） |
| tests/cli/ | CLI のテスト（init・例の生成し直し・既存ファイルの扱い・終了コード） |
| tests/schema/ | Schema のテスト（`valid/` は通る、`invalid/` は弾かれる） |
| examples/template/ | TS の例（scenarios/ は yaml の書き方のテンプレート） |
| examples/template-java/ | Java の例（入力は template の scenarios/） |
## コマンド
- 最初に npm install
- npm run build — 本体（src/ → dist/）。テストと CLI は dist/ を使う
- npm test — build ＋ 全テスト（図・コード生成・Validator のゴールデンテスト、CLI、Schema、例の tsc / vitest）。例の Scenes 型は test:examples が suji gen code で上書きしてから型チェックする
- npm run test:diagram / test:codegen / test:validator / test:cli / test:schema / test:examples — 個別に（先に build）
- node tests/{diagram,codegen,validator}/golden.mjs --update — 正解を作り直す（ルールを変えたときだけ）
- CLI: `npm run suji -- <コマンド>`（`npm link` すれば `suji <コマンド>`）。ふだんは `suji gen`（validate → diagram → gen code → gen test）。例: `npm run suji -- diagram examples/template/scenarios` → build/sujigaki/diagrams/UC-xxx.md（VS Code で図を見るには拡張 bierner.markdown-mermaid）
- 例を生成し直す: `npm run suji -- gen code -c examples/template/sujigaki.config.yaml`（Java は examples/template-java の設定。テスト雛形は既存ならスキップ、作り直すなら `gen test --force --yes`）
## 約束事
- **ルールを変えたら docs/design.md も同じ変更で直す。** 設計書と実装を食い違わせない。
- **ゴールデンテストが落ちたら、本体を直す。** 正解（expected）を変えるのは、ルール自体を変えると決めたときだけ。`--update` したら差分を確認し、変更の説明に含める。
- **生成するだけ。** Sujigaki は図・型・雛形を出すまで。調整は呼び出し元（テンプレートや生成後のコード）が行う。
- **入力の誤りでは生成を止めない。** 止めるのはコマンドの誤り（オプション違い・ファイルなし・yaml の構文エラー・設定の誤り）だけ。
- **Entity の型は生成しない。** アプリ側の型を import する（§5.2）。
- **利用者に見えるもの（init が作るファイル・生成物・CLI のメッセージ）に設計書の節番号（§）を書かない。** 利用者の手元に設計書はない。ソースのコメントには書いてよい。
- 廃止した項目: `branch_from`・`goal`・`fields`・〔戻る〕の文字。復活させない（経緯は design.md）。
