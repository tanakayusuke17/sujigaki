# コード生成（Scenes 型・テスト雛形）のルールのテスト

設計書 §5.2（Scenes 型）・§5.3（テスト雛形）・§5.5（生成用のデータとテンプレート）のルールを、参照実装（`codegen-ref.mjs`）とゴールデンテストで固める。

```sh
npm run test:codegen                       # expected/ と examples/ の生成物に比べる（違えば exit 1）
node tests/codegen/golden.mjs --update     # ルールを変えると決めたときだけ。expected/ と examples/ を書き直す（差分を確認する）
node tests/codegen/golden.mjs tests/codegen/cases/CG01-login.yaml   # 1 ケースだけ
```

- 1 ケース = `cases/<ケース>.yaml`（ユースケース 1 つ）。カタログは `catalog.yaml`（例・図のテストとは別）。
- 正解は `expected/<ケース>/` に置く: `context.json`（生成用のデータ。ルールはここで決まる）、TS の Scenes 型・Vitest、Java の Scenes 型・JUnit 5。
- 生成の条件は既定で TS: `entities.from: ./src/domain`（Scenes 型は `src/generated/scenes/` に置く）、Java: `entities.from: com.example.app.domain`・`package: com.example.app`。ケースごとの変更は `options.yaml`。
- あわせて、`examples/template` と `examples/template-java` の生成物（Scenes 型・テスト雛形）が、いまの参照実装・テンプレートの出力と同じかも比べる。
- `suji` 本体を実装したら、本体の出力をこの `expected/` と比べるテストに置き換える。

| ケース | 書き方 | 確かめること |
|---|---|---|
| CG01 | 設計書 §3.1 / §5.2 の例（ログインする） | 型名、basics は text・分岐は condition_text、Entity の引数、rejoin で戻ったルート。§5.2 の例と同じ出力 |
| CG02 | 設計書 §5.3 の例（アプリを起動する。examples の UC-001 の写し） | ルート 10 本、入れ子、同じ分岐は 1 ルートで 1 回、1 describe に it 1 つ、Java のクラス名の連番、goals のステップへの rejoin |
| CG03 | goals なし、B2 → B3 の線あり | 基本フローの最後のステップを goals にも入れる。分岐のあるステップから、線があれば次へも進む |
| CG04 | CG03 から B2 → B3 の線を消す | 線がなければ次へ進まない。A1 から戻った後は進めず、ルートは 0 本 |
| CG05 | 記号入りの文章、複数ステップの分岐、空の condition、重複 | `_` への置き換え、テスト名は分岐の最後のステップ、condition が空なら text だけ、R9 の連番 |
| CG06 | 分岐元がわからない（人の操作・path なし・自分のフロー）、ステップのない分岐（`steps: []` / `steps:` だけ / 省略） | R4・R8 の分岐はテストにしない（R4 のステップは Scenes 型には出す） |
| CG07 | Entity の type・ラベル・複数・人の操作の path・UC ローカル | 引数と import（既定の import 元） |
| CG08 | カタログの from（モジュール名・`./` のパス）、import 元なし（TS のみ） | 相対パスへの変換、同じ import 元は 1 行、import 元のない Entity は import しない |
