# sujigaki

ユースケースの筋書き（シナリオ）を yaml で書くと、そこから次の 3 つを作るツールです（「ユースケースシナリオ版 OpenAPI」）。

- **ロバストネス図**：レビュー用の md。Mermaid なので GitHub ではそのまま図として表示されます
- **Scenes 型**：シナリオを型として宣言したもの（TypeScript / Java）
- **テスト雛形**：シナリオのルート 1 本につき 1 テスト（Vitest / JUnit 5）

テストの名前は Scenes 型で縛られます。yaml を変えて生成し直すと、古い名前のテストがコンパイルエラーになるので、仕様とテストのズレに気づけます。

> **開発中です（npm には未公開）。** 設計の詳細は [docs/design.md](docs/design.md) にあります。

## 1. yaml を書く

1 ユースケース = 1 ファイルです。画面・データなどの要素は、共有のカタログ（`elements/*.yaml`）に定義します。

```yaml
# scenarios/usecases/UC-002-login.yaml
id: UC-002
name: ログインする
controller: Login              # Scenes 型の名前になる（LoginScenes）
actor: User

basics:                        # 基本フロー（分岐するところまで）
  - id: B1
    text: 会員はログイン画面でIDとパスワードを入力し、ログインボタンを押す
    path: [User, LoginScreen, B2]     # 人 → 画面 → 処理。隣り合う要素が図の矢印になる
  - id: B2
    text: システムはアカウントを検索し、パスワードを照合する
    control: true                     # このステップ自体が処理（Control）になる
    path: [Account]                   # 処理 → データ（自分の ID は先頭に補われる）

alternates:                    # 寄り道。rejoin で戻れる
  - id: A1
    condition: パスワードが一致しない場合
    steps:
      - id: A1-1
        text: システムはエラーメッセージを表示する
        control: true
        path: [B2, LoginScreen]       # 先頭に分岐元（B2）を書く
    rejoin: B1

goals:                         # 分岐して終わる結末
  - id: G1
    condition: パスワードが一致した場合
    steps:
      - id: G1-1
        text: システムはトップ画面を表示する
        control: true
        path: [B2, TopScreen, User]
```

- `path` は省略できます。最初は `text` だけ書き、図を作る段階で足しても構いません。
- 書き方のテンプレートは [examples/template/scenarios/](examples/template/scenarios/) にあります。`path` の書き方は設計書 §3.4 を見てください。
- VS Code で拡張機能「YAML」を入れると、JSON Schema（[schema/0.1/](schema/0.1/)）による補完とチェックが効きます。このリポジトリでは設定済みです（[.vscode/settings.json](.vscode/settings.json)）。

## 2. suji コマンドで生成する

まだ npm に公開していないので、このリポジトリでビルドしてから使います。

```sh
npm install
npm run build
npm link          # suji コマンドが使えるようになる（やめるときは npm unlink -g sujigaki）
```

新しいプロジェクトのディレクトリで、次のように使います。

```sh
suji init -l typescript   # 最初に 1 回。scenarios/ の雛形・sujigaki.config.yaml・VS Code の Schema 設定・.gitignore を作る（-l java も可）
suji gen                  # 入力チェック → 図 → Scenes 型 → テスト雛形をまとめて作る
```

`suji gen` がすることを 1 つずつ実行することもできます。

| コマンド | すること |
|---|---|
| `suji validate` | 入力チェック（`--strict` を付けると、誤りがあれば終了コード 1） |
| `suji diagram` | ロバストネス図 → `build/sujigaki/diagrams/UC-xxx.md` |
| `suji gen code` | Scenes 型（毎回上書き。コミットしない） |
| `suji gen test` | テスト雛形（既にあるファイルはスキップ。コミットする） |

- 入力（既定は `scenarios/`）と出力先・言語は `sujigaki.config.yaml` に書きます（設計書 §6.2）。コマンドで入力を指定することもできます（`suji gen path/to/scenarios`）。入力は、ディレクトリ（中の `sujigaki.yaml` を読む）・ルートファイル・1 ファイルにまとめた yaml のどれでも構いません。
- **入力に誤りがあっても生成は止まりません。** 誤りは図の md の「Validator の結果」にも出ます。
- **ユースケースにフローを足したとき：** `suji gen --dry-run` で、いまのテストと新しい雛形の差分を見て手で足します。`--force` を付けると雛形を作り直します（手で書いた内容は消えます）。
- `--uc UC-001` で 1 ユースケースだけにできます。出力先は `sujigaki.config.yaml` で決めます。全オプションは `suji --help` で見られます。

図の md は、VS Code の拡張機能「Markdown Preview Mermaid Support」を入れると、プレビューで図として表示されます。

生成した型とテストの使い方は [examples/template/](examples/template/)（TypeScript）と [examples/template-java/](examples/template-java/)（Java）を見てください。例は `suji gen -c examples/template/sujigaki.config.yaml` で生成し直せます（`-c` で設定ファイルを指定すると、パスはその設定ファイルの場所から決まります）。`npm link` しない場合は、リポジトリのルートで `npm run suji -- <コマンド>` を使います。

## 開発

```sh
npm test                 # ビルド ＋ 図・コード生成・Validator のゴールデンテスト、CLI のテスト、Schema のテスト、例の tsc / vitest
```

本体は TypeScript で [src/](src/) にあります（Parser → IR → Validator → 図・コード生成。設計書 §2）。生成ルールはゴールデンテスト（[tests/diagram/](tests/diagram/)・[tests/codegen/](tests/codegen/)・[tests/validator/](tests/validator/)）で固めてあります。ルールを変えるときは、設計書も同じ変更で直してください。
