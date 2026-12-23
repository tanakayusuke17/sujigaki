# ロバストネス図の生成ルールのテスト

設計書 §5.1「生成の手順」のゴールデンテスト。suji 本体（`src/generators/diagram/`、`npm run build` で `dist/`）を使い、yaml の書き方が例と違う場合でも図が 1 通りに決まることを確かめるテスト。

```sh
# expected/ と比較する（違えば exit 1）
node tests/diagram/golden.mjs
# ルールを変えたときに expected/ を書き直す
node tests/diagram/golden.mjs --update
```

比べるのは図の本体（ノードと線。`mermaidCore`）。レビュー用の md 全体は `suji diagram <入力>`（リポジトリでは `npm run suji -- diagram <入力>`） で出せる（`--format plantuml` で md の図を PlantUML にする。設計書 §5.1）。

| ケース | 書き方 | 確かめること | 結果 |
|---|---|---|---|
| TC01 | 設計書の例のまま | 基準 | 例どおり |
| TC02 | `[ServiceListScreen, B3, B2]`（逆順） | 逆に書くと矢印も逆になる | `画面 → B3 → B2` |
| TC03 | control に `[ServiceListScreen]`（入力のつもり） | 自分の ID を補う位置 | 先頭に補うので `B2 → 画面`（出力）。入力は `[画面, B2]` と書く |
| TC04 | `[B2, ExampleData, B3, ...]`（データが途中） | Entity をはさんだ線 | `B2 — データ`（矢印なし）、Entity を飛ばして `B2 → B3` |
| TC05 | 基本と代替で同じ 2 ノードを逆向きに使う | 線をまとめるか | まとめない（フローごと・向きごとに別の線） |
| TC06 | 最後のステップが人の操作、Control のない代替フロー | フローの終点 | フローの終点 = 最後の `path` の最後の要素（合流の始点に使う） |
| TC07 | control の `path` を省略 / `path: []` | 線のない Control | どちらも描かない（線の端にならないため） |
| TC08 | `rejoin: B1`（人の操作に戻る） | 合流先 | B1 の `path` の最初の画面（Boundary）へ破線の矢印（文字なし） |
| TC09 | 基本と代替が同じ線を使う、`rejoin` が自分の終点と同じ | ラベルの混ざり方、自分への線 | ラベルのある線同士は別々に残す。ラベルのない重複線は消す。自分への線は描かない |
| TC10 | `goals` を `alternates` と同じ形で書く | 分岐の線 | 分岐の最初の線に condition。ゴールは図に描かない |
| TC11 | 分岐の最初が人の操作、`alternates` と `goals` の併用 | condition の位置、人の操作への合流 | condition は最初の線（User → 画面）。人の操作の text は出ない |
| TC12 | `[ExampleData, ExampleDraft]` など Entity が並ぶ | Entity 同士をつなぐか | つながない。どれも直前の処理につなぐ |
| TC13 | 別のフローが同じ向きの同じ線を通る | 重複した矢印 | ラベルのある線を残し、ラベルのない線を消す。全部ラベルなしなら 1 本 |
| TC14 | 分岐の最初のステップの path の先頭に分岐元を書く（自分の ID は省略） | 分岐元の決め方、自分の ID を補う位置 | 分岐元 = path の先頭（ほかのフローの control）。自分の ID は分岐元のすぐ後ろに補う |
