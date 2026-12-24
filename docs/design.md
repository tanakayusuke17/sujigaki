# Sujigaki 設計書 (v0.1 ドラフト)

> **Sujigaki**（筋書き）: ユースケースの筋書き（シナリオ）から、図・型・テスト雛形を作る。CLI は `suji`。

> 「ユースケースシナリオ版 OpenAPI」
> `scenario.yaml` を唯一の正 (Single Source of Truth) とし、そこから
> **ロバストネス図 / Scenes 型（シナリオの型宣言） / テスト雛形 / ドキュメント** を生成する。
> 将来的にはコード側から逆生成・差分検出も行う。

---

## 1. 目的とスコープ

| # | やりたいこと | 方向 | フェーズ |
|---|---|---|---|
| A | scenario.yaml → ロバストネス図 | spec → 図 | **MVP** |
| B | scenario.yaml → **Scenes 型**（シナリオを型として宣言。Entity はアプリ側の型を import） | spec → code | **MVP** |
| C | scenario.yaml → テスト雛形（**ルートごとに 1 テスト**） | spec → test | **MVP** |
| C' | 未テストのルート・goal の報告 | test → spec | Phase 2 |
| B' | scenario.yaml → 実装スタブ（任意。テンプレートで出す） | spec → code | MVP（既定オフ） |
| D | コード → scenario.yaml / ロバストネス図 | code → spec | Phase 2 |
| E | spec とコードの依存関係のズレ検出 (`check`) | 双方向 | Phase 2 |

**方針: Spec-first を主、Code-first は補助。**
OpenAPI と同じく、yaml を先に書く方が入力の誤り（未定義の ID・存在しない分岐元など）を機械的に検出でき、
生成物も安定する。

**コード生成の方針: 実装ではなく「仕様の型」を生成する（Scenes 方式）。**
実装の骨組み（クラス・抽象クラス）を生成すると、Control の粒度とクラスの粒度が合わない・フレームワークごとに形が違う・削除や改名で古いスタブが残る、といった問題が出る。
そこで、シナリオそのものを型として生成し、**テストを型で結び付ける**ことで仕様と実装のズレを検知する。実装の形は縛らない。

**位置付け: 外部ライブラリ（CLI ＋ 小さなランタイム）。**
Sujigaki が受け持つのは「yaml を読んで、図・型・テスト雛形を生成する」ところまで。
アプリの振る舞いを確かめる本格的なテストは、呼び出し元のプロジェクトが生成された雛形を使って書く（Sujigaki は雛形と goal の型を渡すだけ）。
Sujigaki 自身のテストは、生成ルールのゴールデンテスト（yaml → 期待する出力。§9 `tests/`）で足りるものとする。

---

## 2. 全体アーキテクチャ

```
                 ┌──────────────┐
 scenario.yaml ─▶│   Parser     │──┐
                 └──────────────┘  │       ┌───────────────┐
                                   ├──────▶│  IR (Model)   │
 code + @annotations ─▶ Extractor ─┘       └──────┬────────┘
        (Phase 2)                                 │
                                         ┌────────▼────────┐
                                         │   Validator     │ ← 入力チェック
                                         └────────┬────────┘
              ┌───────────────┬──────────────────┼──────────────────┐
              ▼               ▼                  ▼                  ▼
        Diagram Gen      Code Gen           Test Gen           Docs Gen
     (Mermaid/PlantUML) (Scenes 型:        (ルートごと:        (Markdown)
                          ts/java)          vitest/junit5)
```

- **IR (中間表現)** を中心に置くのが肝。入力 (yaml / コード) と出力 (図 / コード / テスト) を疎結合にする。
- Generator は **プラグイン + テンプレート** 方式 (openapi-generator と同じ発想)。言語追加はテンプレート追加で済む。
- 生成コードから使う**小さなランタイムライブラリ**を言語ごとに提供する（§5.2 / §5.3）。

---

## 3. scenario.yaml 仕様

### 3.1 サンプル

```yaml
sujigaki: 0.1
info:
  title: 会員サイト
  version: 1.0.0

# 要素カタログ（複数ユースケースで共有）
elements:
  actors:
    User:        { label: 会員 }
  boundaries:
    LoginScreen: { label: ログイン画面 }
    TopScreen:   { label: トップ画面 }
  entities:
    Account:     { label: アカウント }   # 型はアプリ側のものを使う（§5.2）

usecases:
  - id: UC-002
    name: ログインする
    controller: Login      # Scenes 型・テストの名前に使う識別子 (UC と 1:1)
    actor: User
    preconditions: [会員登録済みである]
    postconditions: [ログイン状態になる]

    # 基本フロー
    basics:
      - id: B1
        text: 会員はログイン画面でIDとパスワードを入力し、ログインボタンを押す
        path: [User, LoginScreen, B2]
      - id: B2
        text: システムはアカウントを検索し、パスワードを照合する
        control: true       # このステップ自体がコントロールになる（ラベル = text）
        path: [B2, Account]

    # 代替フロー（寄り道。戻ることもある）
    alternates:
      - id: A1
        condition: パスワードが一致しない場合
        steps:
          - id: A1-1
            text: システムはエラーメッセージを表示する
            control: true
            path: [B2, A1-1, LoginScreen]
        rejoin: B1          # 戻り先 (省略時は終了)

    # ゴール（分岐して終わる結末）。書き方は alternates と同じ
    goals:
      - id: G1
        condition: パスワードが一致した場合
        steps:
          - id: G1-1
            text: システムはトップ画面を表示する
            control: true
            path: [B2, G1-1, TopScreen, User]
```

### 3.2 設計上のポイント

- **`path` で接続を表現**: ステップ内の要素列の隣接ペアがロバストネス図のエッジになる（書き方は §3.4）。
  **`path` は省略できる**。最初は `text` だけでシナリオを書き、図を作る段階で `path` を書き足せばよい（省略したステップは図に出ず、Scenes 型の引数は `Empty`）。
  文章 (`text`) と構造 (`path`) を分けることで、自然言語のシナリオを保ちつつ機械処理できる。
  `path` に含まれる Entity は、Scenes 型でそのステップの**引数**にもなる（§5.2）。
- **`control: true`**: そのステップ自体がロバストネス図のコントロールになる（ID = ステップ ID、ラベル = `text`）。
  `path` の中ではステップ ID で参照する。**自分の ID が `path` にないときは先頭に自動で補う**（`path: [Account]` → `[B2, Account]`）。
  自分を途中に置きたいとき（`[B2, A1-1, LoginScreen]` など）だけ明示する。コントロールを `elements` に別途定義する必要はない。
  `elements.controls` は複数のユースケースで共有するコントロールだけに使う。
- **`controller`**: ユースケースと 1:1 で対応する英字の識別子。Scenes 型名 (`LoginScenes`)・テストクラス名に使う。
- **構成は `basics`（基本フロー）→ `alternates`（代替フロー）→ `goals`（結末）の順**。上から読めばシナリオが追える。
- **`alternates` と `goals` は同じ書き方**（`id` / `condition` / `steps`）。違いは意味だけ:
  - `goals`: 分岐して**終わる**結末（成功・失敗など）。`basics` は分岐するところまで書けばよい。
  - `alternates`: 途中で分かれる**寄り道**。`rejoin` で戻れる（`goals` には `rejoin` を書かない）。
- **ルート 1 本 = 1 テスト。** シナリオを最初から最後まで通る道筋（ルート）ごとにテストを作る（数え方は §5.3）。ルートの終わりは `alternates` / `goals` の各分岐の最後か、`goals` が 1 つもないときは `basics` の最後。
  テストの名前は、ルートが終わった分岐の `〈condition〉_〈最後のステップの text〉`（§5.2）。同じ名前のテストが複数のルートに出ることがある（`describe` の入れ子で区別する）。名前を変えたいときは、生成されたテストを呼び出し元で書き換える。
- **`condition` は図に出る。** 分岐の最初の線のラベルになる（§5.1）。
- **分岐元は `path` だけで決まる**（`branch_from` は書かない）。分岐の最初のステップの `path` の**先頭に分岐元のステップ ID**（ほかのフローの `control: true` のステップ）を書く。
  - `control: true` で自分の ID を書かなければ、**分岐元のすぐ後ろ**に補う（`[B2, LoginScreen]` → `[B2, A1-1, LoginScreen]`）。分岐の最初のステップ以外は、これまでどおり先頭に補う。
  - 最初のステップが人の操作なら、分岐元から書き始める（`[B2, User, LoginScreen, A1-2]`）。
  - 先頭が分岐元でなければ「分岐元がわからない」（R4）。図はそのまま描き、その分岐からはテストのルートを作らない。
  - 図の線と分岐元が同じ 1 か所から決まるので、食い違わない。
- **Actor / Boundary / Entity は `elements` に定義**し、ユースケースからは ID 参照。複数 UC で同じ Entity/Boundary を共有できる（OpenAPI の `components` 相当）。
- **ファイル分割を前提**とする（§3.3）。3.1 のサンプルは説明用に 1 ファイルにまとめたもの。
- **JSON Schema を提供**し、VS Code の yaml-language-server で補完・バリデーションを効かせる（§3.5）。

### 3.3 ファイル構成（複数人開発向け）

1 ファイルに全 UC を書くと、同じファイルを全員が編集してコンフリクトが起き、レビュー差分も読みにくい。
そのため **1 ユースケース = 1 ファイル**、共有要素はドメイン単位のカタログに分ける。

```
scenarios/
  elements/            ← 共有カタログ（ドメイン単位で分ける）
    auth.yaml
    order.yaml
  usecases/            ← 1ユースケース＝1ファイル（担当者ごとに分かれる）
    UC-001-launch.yaml
    UC-002-login.yaml
  sujigaki.yaml    ← ルート（usecases/*.yaml を glob で読む）
```

```yaml
# scenarios/sujigaki.yaml
sujigaki: 0.1
info: { title: 会員サイト, version: 1.0.0 }
elements:
  - $ref: ./elements/*.yaml
usecases:
  - $ref: ./usecases/*.yaml
```

```yaml
# scenarios/elements/auth.yaml
actors:
  User:        { label: 会員 }
boundaries:
  LoginScreen: { label: ログイン画面 }
entities:
  Account:     { label: アカウント }                       # 型はアプリ側の Account
  Profile:     { label: プロフィール, type: MemberProfile, from: "@acme/member" }   # 型名・import 元を個別に指定
```

```yaml
# scenarios/usecases/UC-002-login.yaml
id: UC-002
name: ログインする
controller: Login
actor: User

elements:              # この UC でしか使わない要素はローカル定義してよい
  boundaries:
    TopScreen: { label: トップ画面 }

basics:
  - id: B1
    text: ...
    path: [User, LoginScreen, B2]
  - id: B2
    text: ...
    control: true
    path: [B2, Account]

alternates:
  - ...

goals:
  - id: G1
    condition: ...
    steps:
      - ...
```

ルール:

- **ID は全体で一意**。要素 ID・`controller` の重複（カタログ間、カタログとローカル定義の間）は Validator が error にする。
- **ローカル定義 → カタログへ昇格**: 1 UC でしか使わない要素は UC ファイル内で定義してよく、2 つ目の UC から参照されたらカタログへ移す（他 UC のローカル要素は参照できない。参照すると未定義の要素として R3 の error になる）。カタログが先回りして肥大化するのを防ぐ。
- **生成物はコミットしない**（図・Docs・Scenes 型）。CI / ビルド前に生成し、図は PR にプレビューとして出す。生成物同士のコンフリクトをなくすため。
  手で編集するテスト雛形・実装スタブ（任意）は生成後に人のコードになるのでコミットする（§6.1）。
- CLI の入力は**ルートファイル**（`scenarios/sujigaki.yaml`）。単一ファイル（3.1 の形式）も引き続き受け付ける。

### 3.4 path の書き方（ガイド）

`path` はこのフォーマットでいちばん間違えやすい項目なので、書き方をまとめておく。

#### 基本

- **ステップの順番と `path` の順番は別もの。** ステップの順番は `basics` / `steps` に並べた順で決まる。`path` には「そのステップの中で、何から何へ流れるか」を書く。
- **`path` は左から右へ流れる。** 隣り合う 2 つが 1 本の矢印になり、向きは書いた順（`[User, ExampleScreen, B2]` → `User → ExampleScreen → B2`）。逆に書けば矢印も逆になる（`[ExampleScreen, B3]` は「画面 → 処理」= 入力、`[B3, ExampleScreen]` は「処理 → 画面」= 出力）。
- Entity（データ）との線だけは向きを付けないので、データの前後はどちらに書いても同じ。
- **Entity は並べて書ける。** Entity は直前の処理につながるので、`[ServiceData, UserData]` は「処理がサービス情報とユーザー情報の両方を使う」になる（データ同士はつながらない）。
- **`path` は省略できる。** 迷ったら最初は `text` だけ書き、図を作る段階で足す（省略したステップは図に出ない）。

#### 書けるもの

| 書けるもの | 書き方 |
|---|---|
| Actor / Boundary / Entity（`elements` の要素） | 要素 ID（`User`, `ExampleScreen`, `ExampleData`） |
| コントロール（`control: true` のステップ） | ステップ ID（`B2`, `A1-1`） |
| `control: true` **でない**ステップ | **書けない**（R3 error） |

#### おすすめのつなぎ方（チェックはしない）

```
Actor ── Boundary ── Control ── Entity
                       │
                    Control
```

| 一般的なつなぎ方 | 一般的には避けるつなぎ方 |
|---|---|
| Actor – Boundary | Actor – Control（画面を通さずに処理を呼んでいる） |
| Boundary – Control | Actor – Entity（画面・処理を通さずにデータを触っている） |
| Control – Control | Boundary – Boundary / Boundary – Entity / Entity – Entity |
| Control – Entity | |

**人は画面（Boundary）を通してシステムとやり取りし、データ（Entity）には処理（Control）を通して触る**のがロバストネス図の一般的な書き方。
ただしチームごとに書き方が違うため、**Sujigaki はつなぎ方をチェックしない**（error も warning も出さない。§4）。

#### 主語で見分ける

| ステップの主語 | `control` | `path` の形 |
|---|---|---|
| 「ユーザーは〜する」（人の操作） | 付けない | `[User, 画面, 呼び出す処理]` |
| 「システム／フロントは〜する」（処理） | `control: true` | `[触るデータ]` や `[画面, User]`（自分の ID は先頭に自動で補われる） |

**自分の ID の自動補完は「出力」の書き方。** `control: true` のステップで自分の ID を書かないと先頭に補われるので、`[ServiceListScreen]` は `B2 → サービス一覧画面`（処理が画面に出す）になる。画面から処理への**入力**を書きたいときは、`[ServiceListScreen, B2]` と自分を後ろに明示する。

#### よくあるパターン

```yaml
# 1. ユーザーが画面を操作して、処理を呼び出す
- id: B1
  text: ユーザーはサービス画面を開く
  path: [User, ExampleScreen, B2]

# 2. 処理がデータを取得・保存する（自分の ID は省略 → [B2, ExampleData]）
- id: B2
  text: フロントはサービス情報を取得する
  control: true
  path: [ExampleData]

# 3. 処理が結果を画面に表示する（→ [B3, ExampleListScreen, User]）
- id: B3
  text: フロントはサービス一覧を表示する
  control: true
  path: [ExampleListScreen, User]

# 4. 分岐: 最初のステップの path は分岐元から書く（自分の ID は省略すると分岐元のすぐ後ろに補われる）
- id: A1-1
  text: システムはエラーを表示する
  control: true
  path: [B2, A1-1, ExampleScreen, User]
```

```yaml
# 5. 更新・登録・削除は「人の操作」と「処理」の 2 ステップに分ける
#    （人はデータに直接触れないので、データにつなぐのは処理のステップ）
- id: A2-1
  text: ユーザーはサービス情報を更新する
  path: [User, ExampleScreen, A2-2]     # 人 → 画面 → 更新処理
- id: A2-2
  text: システムはサービス情報を更新する
  control: true
  path: [ExampleData]                   # 更新処理 → データ（Scenes 型の引数にもなる）
```

#### よくある迷い（参考。チェックはしない）

| 迷い | 例 | 一般的な書き方 |
|---|---|---|
| ステップの順番を `path` で表そうとする | B2 に `path: [B1, ExampleData]` | ステップの順番は並び順で決まる。`path: [ExampleData]` |
| 入力のつもりで自分を省略する | B2（画面から受け取る処理）に `path: [ExampleScreen]` | 省略すると `B2 → 画面`（出力）になる。入力は `[ExampleScreen, B2]` と明示する |
| 人が処理を直接呼ぶ | `path: [User, B2]` | 間に画面を入れる。`[User, ExampleScreen, B2]` |
| 人がデータを直接触る | `path: [User, ExampleData, A2-2]` | 画面 → 処理 → データの順にする。`[User, ExampleScreen, A2-2]` ＋ 処理のステップで `[ExampleData]`（パターン 5） |
| 画面がデータを直接触る | `path: [User, ExampleScreen, ExampleData, A2-2]` | 画面とデータの間に処理を入れる（パターン 5） |
| 人の操作に `control: true` を付ける | 「ユーザーは〜を更新する」が control | 人の操作は control にしない（主語で見分ける） |
| control のステップの文章が線に出ると思う | — | control の文章はノード（円）に出る。線のラベルには出ない（§5.1） |

---

### 3.5 JSON Schema（エディタの補完とチェック）

yaml を書く人が、**書いている最中に**項目名の補完・説明・誤りの赤線を受けられるようにする（図を生成する前に気づける）。

| ファイル | Schema | 割り当て（例） |
|---|---|---|
| ユースケース | `schema/0.1/usecase.schema.json` | `**/scenarios/usecases/*.yaml` |
| 要素カタログ | `schema/0.1/elements.schema.json` | `**/scenarios/elements/*.yaml` |
| ルート（単一ファイル形式も） | `schema/0.1/root.schema.json` | `**/scenarios/sujigaki.yaml` |
| 設定 | `schema/0.1/config.schema.json` | `**/sujigaki.config.yaml` |

- 形式は JSON Schema draft-07（VS Code の拡張「YAML」redhat.vscode-yaml がいちばん安定して扱える版）。ファイルの種類ごとに分け、補完がそのファイルの項目だけになるようにする。
- **説明を厚く書く。** `path`・`control`・`condition`・分岐元の書き方など、間違えやすい項目にはホバーで出る説明（`markdownDescription`）に例を入れる。
- **Schema で弾くもの:** 必須項目の抜け（R13）、`controller` が識別子でない（R7）、知らない項目（綴り間違い）、`goals` の `rejoin`（R4 の一部）、型違い。
- **Schema では弾かないもの（Validator の担当）:** ID の参照先があるか（R3）、分岐元がわかるか（R4）、ID の重複（R14）など、ファイルをまたぐ・意味を見るもの。
- **廃止した項目**（`branch_from`・`goal`・`fields`）はエラーにせず、取り消し線と「廃止」の説明を出す（`deprecationMessage`）。古い yaml も読めるようにするため。
- **空のままの項目**（`alternates:` だけ書いて中身なし、など）は「なし」として扱い、エラーにしない。テンプレートを埋めながら書けるように。分岐の `steps` も省略・空でよい（ステップのない分岐は R8 の info。テストは作らない）。
- 割り当ては `.vscode/settings.json` の `yaml.schemas` で行う（`suji init` が書く）。このリポジトリでは `.vscode/settings.json` に設定済み。
- Schema 自体のテスト: `tests/schema/validate.mjs --all`（例・テストケースが通ること、`tests/schema/invalid/` が弾かれること）。

## 4. Validator

**チェックするのは「入力の誤り」だけ。** ロバストネス図の書き方（どの要素をどうつなぐか、Control の名前の付け方など）はチームごとに違うため、つなぎ方やモデリングの良し悪しには error も warning も出さない。

| 規則 | 内容 | 重大度 |
|---|---|---|
| R3 | `path` 内の ID が `elements`、または同じ UC の `control: true` のステップに存在しない（`control: true` でないステップ ID を書いた場合も含む） | error |
| R4 | 分岐元がわからない（分岐の最初のステップの `path` の先頭が、ほかのフローの `control: true` のステップでない）。`rejoin` が存在しないステップを指す。`goals` に `rejoin` が書かれている | error |
| R7 | `controller` がない / 識別子として不正 / 重複している | error |
| R13 | 必須項目（`id` / `name` / `controller` / `actor` / `basics`、ステップの `id` / `text`、`alternates` / `goals` の `id` / `condition`）がない | error |
| R14 | ID（要素 ID・ステップ ID・フロー ID）が重複している | error |
| R8 | 分岐にステップがなく、Scenes の key・テストの名前を作れない（そのフローのテストは生成しない） | info |
| R9 | 正規化後の key が同じグループ内で重複した（自動でステップ ID を付けて区別する） | info |

- error は位置付きで出す（例: `UC-001 / B2 / path[1]: ExampleData は定義されていない (R3)`）。
- **入力の誤り（error）があっても生成は止めない。** 誤りは図に重ね、md の「Validator の結果」に位置付きで出し、生成できるところはすべて生成する（書きかけの yaml でも図とコードを見ながら直せるように）。`suji validate` やCI で error を失敗にしたいときは `--strict` を付ける。
- **止めるのはコマンドの誤りだけ:** 存在しないオプション・サブコマンド、ファイルが見つからない、yaml として読めない（構文エラー）、`sujigaki.config.yaml` の誤り。終了コード 2 で止め、何も書き出さない。
- info は知らせるだけ。
- R10（`goals` のキーがフロー ID でない）は、`goals` を `alternates` と同じ形にしたため廃止。
- `branch_from` は廃止（分岐元は `path` の先頭で決める）。古い yaml に残っていても無視する。
- 廃止した規則: R1 / R2（つないでよい組み合わせ）、R5（参照されない要素）、R6（Control 名が動詞句か）、R11（path の省略）、R12（フローの終わり方）。ロバストネス図の書き方に関するもので、チームによって正解が違うため。

---

## 5. 出力仕様

### 5.1 ロバストネス図

ユースケース 1 つにつき 1 枚（＋ 任意で全体図）を生成する。以下は UC-000 で試しながら固めた生成方法。

#### 出力ファイル

| ファイル | 中身 | 用途 |
|---|---|---|
| `UC-xxx.md` | 図 ＋ goals 一覧 ＋ 接続の一覧 ＋ 展開後の path ＋ Validator の結果。図の形式は `gen.diagram.format` で選ぶ（下記） | レビュー用。フローの表は yaml と重複するので載せない |

**出すのは md だけ。** 図の単体ファイル（`.mmd`・`.html`・`.puml`）や画像は作らない。md の図は md の中のコードブロックそのものなので、ほかのツールに貼りたいときは md からコピーする。

**`gen.diagram.format`（md に埋め込む図の形式）:**

| 値 | md の図 |
|---|---|
| `mermaid`（既定） | ` ```mermaid ` のコードブロック |
| `plantuml` | ` ```plantuml ` のコードブロック |

**レビューは md で完結させる。** GitHub などは md の Mermaid をそのまま図として表示できる。手元の VS Code で見るときは、拡張機能「Markdown Preview Mermaid Support」（`bierner.markdown-mermaid`）で md のプレビューに図を出す（標準のプレビューは Mermaid を図にしない）。SVG・PNG などの画像は、ブラウザなどの重い道具が要るので作らない。

**展開後の path:** `path` には暗黙のルール（自分の ID の自動補完、Entity のつなぎ方）があるため、md にはステップごとに「書いた path → 展開後 → 図の線」を出す。書いた人が、意図どおりに解釈されたかをその場で確かめられるようにするため。

| ステップ | 書いた path | 展開後 | 図の線 |
|---|---|---|---|
| B1 | `[User, TopScreen, B2]` | 同じ | User → TopScreen<br>TopScreen → B2 |
| B2 | `[ServiceData, UserData]` | `[B2, ServiceData, UserData]`（自分の ID を補完） | B2 — ServiceData<br>B2 — UserData |
| G1 / G1-1 | `[B2, G1-1, ServiceListScreen]` | 同じ | B2 → G1-1<br>G1-1 → ServiceListScreen |

`path` を省略したステップは「（省略）／図に出ない」と出す。

出力先は `gen.diagram.out`（既定 `build/sujigaki/diagrams`）。生成物なのでコミットしない（§3.3）。

#### 生成の手順

誰が実装しても同じ図になるよう、判断が要るところはすべて決めておく（`tests/diagram/` のケースで確認済み）。

**用語**

- **始点 / 終点（ステップ）**: `control: true` のステップならそのステップ自身。そうでなければ、展開後の `path` の最初 / 最後の要素。
- **フローの終点**: `path` を持つ最後のステップの終点（最後のステップが人の操作なら、その `path` の最後の要素。例: `[ServiceListScreen, User]` なら User）。`path` を持つステップが 1 つもなければ「なし」。

1. **`path` を展開する**
   - `control: true` のステップで、`path` に自分の ID がなければ先頭に補う（`[ExampleData]` → `[B2, ExampleData]`、`[]` → `[B2]`）。
   - `path` を省略したステップは図に出さない（展開もしない）。
2. **線を作る**（`basics` → `alternates` → `goals` の順、各フローはステップの順、ステップ内は `path` の順に処理する）
   - 展開後の `path` の隣り合う 2 つを、**書いた順の矢印**にする（`[B2, B3, ServiceListScreen]` → `B2 → B3 → サービス一覧画面`、`[ServiceListScreen, B3, B2]` → `サービス一覧画面 → B3 → B2`）。
   - **Entity はつなぎの列から外し、直前の Entity でない要素（ふつうは処理）につなぐ。** Entity 同士はつながない。
     - `[B2, ServiceData, UserData]` → `B2 — サービス情報`、`B2 — ユーザー情報`
     - `[B2, ExampleData, B3, ServiceListScreen]` → `B2 — データ`、`B2 → B3 → 画面`（Entity を飛ばして前後をつなぐ）
     - 先頭に Entity が並んだとき（`control: true` でないステップなど）は、最初に出てくる Entity でない要素につなぐ。
   - **Entity との接続は矢印を付けず、ただの線**にする（ロバストネス図ではデータへの接続に向きを付けないため）。Mermaid は `---` / `-.-`、PlantUML は `--` / `..`。
   - **線はフローごと・向きごとに作る。** 同じフローの中で同じ 2 ノード・同じ向きの線は 1 本にまとめるが、違うフローの線や逆向きの線はまとめない（ラベルがどのフロー・どの向きのものか分からなくなるため）。Entity との線だけは向きがないので、同じフローの中なら向きを問わず 1 本。
   - `basics` の線は**実線**、分岐（`alternates` / `goals`）の線は**破線**。
   - **重複した線を整理する**（手順 3 のラベルを付けた後に行う）: 同じ 2 ノード・同じ向き（Entity との線は向きを問わない）の線が複数のフローにあるときは、**ラベルのある線を残し、ラベルのない線を消す**。全部ラベルなしなら最初の 1 本だけ残す。ラベルのある線同士は、どちらも残す（条件や操作の違いが分かるように）。
     - 例: G3 の `A3-1 → G3-1`（ラベル「予期せぬエラーが発生した場合」）と、G4 が通る `A3-1 → G3-1`（ラベルなし）→ G3 の線だけ残す。
3. **線のラベルを付ける**
   - `basics`: その線を使った `control: true` **でない**ステップの `text`（複数あれば改行で並べる。同じ文章は 1 回）。
   - 分岐（`alternates` / `goals`）: そのフローの**最初の線に `condition`** を載せる（`path` を持つ最初のステップの、最初の線）。分岐の中の人の操作の `text` は載せない（条件で何が起きたかが分かるため）。
   - `control: true` のステップの文章は線に載せない（ノード自体に表示されるため。線にも載せると「流れ」に見えてしまう）。
4. **合流を描く**: `rejoin` がある代替フローは、そのフローの終点から、戻り先へ**ラベルのない破線の矢印**を引く（文字は付けない。矢印の向きで戻ることが分かるため）。
   - 戻り先が `control: true` のステップなら、そのステップ（Control）。
   - 戻り先が人の操作（例 `rejoin: B1`、`path: [User, LoginScreen, B2]`）なら、その `path` の**最初の Boundary（画面）**。Boundary がなければ `path` の最初の要素。
   - 同じ向きの線がすでに `path` で引かれていれば引かない（同じ矢印が 2 本にならないように）。
   - 終点と始点が同じノードなら引かない（自分自身への線は描かない）。どちらかが「なし」の場合も引かない。
5. **ノードを決める**: 線・合流のどれかの端になった要素だけをノードにする。`path` が自分だけの Control（`path: []`）は図に出ない。
6. **入力の誤りを重ねる**: 未定義の要素は赤い破線の枠で描き、md の「Validator の結果」に位置付きで書く。つなぎ方は色分けしない（§4）。

**ゴールは図に描かない。** 結末は分岐の `condition` と最後の画面で分かるため、ゴールの楕円・矢印は出さない。ゴール名（`〈condition〉_〈最後のステップの text〉`）は md の「goals 一覧」、Scenes 型、テストで使う（§5.2）。

**出力の決まり（差分が安定するように）**

- ノードの ID: 要素 ID・ステップ ID の英数字と `_` 以外を `_` に置き換える（`A1-1` → `A1_1`）。
- ノードの並び: Actor → Boundary → Control → Entity の順。同じ種類の中では `path` に最初に出てきた順。
- 線の並び: 手順 2 で最初に出てきた順 → 合流。
- Entity との線は、最初に出てきた向きで書く（`B2 --- ExampleData`）。

#### 見た目のルール

| 要素 | Mermaid の形 | PlantUML |
|---|---|---|
| Actor | 四角＋人のアイコン `["👤 ユーザー"]` | `actor` |
| Boundary | 平行四辺形 `[/サービス一覧画面/]` | `boundary` |
| Control | 円 `((フロントはサービス情報を取得する))` | `control` |
| Entity | 円柱 `[(サービス情報)]` | `entity` |

| 線 | 意味 |
|---|---|
| 灰色の実線矢印 | 基本フローの処理の流れ |
| 灰色の実線（矢印なし） | 基本フローでの Entity（データ）との接続 |
| 灰色の破線矢印 | 分岐（`alternates` / `goals`）の処理の流れ。最初の線に `condition` |
| 灰色の破線（矢印なし） | 分岐での Entity（データ）との接続 |
| 灰色の破線矢印（ラベルなし） | 合流（`rejoin`）。分岐の終わりから戻り先へ |

- `«actor»` などのステレオタイプ表記は付けない。形と色で区別し、凡例を図の上に置く。
- 並びは左から Actor → Boundary → Control → Entity（`flowchart LR` / `left to right direction`）。出力の矢印（Control → Boundary）は右から左へ戻る向きになる。
- 表示環境のテーマで色が変わらないよう、図の先頭でテーマ（`%%{init: {'theme': 'default'}}%%`）と線の既定色（`linkStyle default` = グレー）を固定する。
- Mermaid の Control は円で代用しているため、正式な記号（矢印付きの円）にはならない。正式な記号で見たい場合は `gen.diagram.format: plantuml` にする（md の図が PlantUML になる）。

#### モデリングのコツ（図が読みやすくなる yaml の書き方）

- 入口の画面と結果の画面が違うなら、Boundary を分ける（例: サービス一覧画面 / エラー画面）。行き先が図ではっきりする。
- `basics` は分岐するところまで書き、成功・失敗などの結末はそれぞれ `goals` に分ける（最初のステップの `path` を分岐元から書く）。条件が線に出るので、どちらに進むかが図で分かる。
- 分岐の最初のステップの `path` は分岐元から書き始める（`[B2, G1-1, ServiceListScreen]`）。分岐元とつながり、そこに `condition` が載る。

#### 例（UC-000 テンプレートから生成）

```yaml
controller: openServiceListView
basics:
  - id: B1
    text: ユーザーはサービス一覧画面を開く
    path: [User, TopScreen, B2]       # 人 → 画面 → 処理（トップ画面は UC ローカルの要素）
  - id: B2
    text: フロントはサービス情報を取得する
    control: true
    path: [ServiceData, UserData]
alternates:
goals:
  - id: G1
    condition: サービス情報の取得に成功した場合
    steps:
      - id: G1-1
        text: フロントはサービス一覧を表示する
        control: true
        path: [B2, G1-1, ServiceListScreen]
  - id: G2
    condition: サービス情報の取得に失敗した場合
    steps:
      - id: G2-1
        text: フロントはエラーを表示する
        control: true
        path: [B2, G2-1, ErrorScreen]
```

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart LR
  %% 列: Actor → Boundary → Control → Entity。矢印は path の順（処理の流れ）
  User["👤 ユーザー"]:::actor
  TopScreen[/トップ画面/]:::boundary
  ServiceListScreen[/サービス一覧画面/]:::boundary
  ErrorScreen[/エラー画面/]:::boundary
  B2((フロントはサービス情報を取得する)):::control
  G1_1((フロントはサービス一覧を表示する)):::control
  G2_1((フロントはエラーを表示する)):::control
  ServiceData[(サービス情報)]:::entity
  UserData[(ユーザー情報)]:::entity

  User -->|"ユーザーはサービス一覧画面を開く"| TopScreen
  TopScreen -->|"ユーザーはサービス一覧画面を開く"| B2
  B2 --- ServiceData
  B2 --- UserData
  B2 -.->|"サービス情報の取得に成功した場合"| G1_1
  G1_1 -.-> ServiceListScreen
  B2 -.->|"サービス情報の取得に失敗した場合"| G2_1
  G2_1 -.-> ErrorScreen

  classDef actor fill:#fff7e6,stroke:#d48806,color:#000
  classDef boundary fill:#e6f4ff,stroke:#1677ff,color:#000
  classDef control fill:#f6ffed,stroke:#389e0d,color:#000
  classDef entity fill:#f9f0ff,stroke:#722ed1,color:#000
  classDef unknown fill:#fff1f0,stroke:#cf1322,stroke-dasharray:4 3,color:#000
  linkStyle default stroke:#595959,stroke-width:1.5px
```

### 5.2 コード生成（Scenes 型）

**対象言語: TypeScript / Java。** どの言語でも同じ構造で表現する:

> **Scenes = 3 つのグループ（basics / alternatives / goals）× 名前付きの項目 × 引数**

単位は **1 ユースケース = 1 Controller = 1 Scenes 型**。
型名は `controller` の先頭を大文字にして `Scenes` を付ける（`controller: openServiceListView` → `OpenServiceListViewScenes`）。ファイル名・テスト名も同じ名前にする。

**yaml との対応:**

| Scenes | 元になる yaml | 例 (UC-002 ログインする) |
|---|---|---|
| `basics` | `basics` の各ステップの `text`（分岐するところまで） | `会員はログイン画面でIDとパスワードを入力し_ログインボタンを押す` |
| `alternatives` | `alternates` の各ステップを **`〈condition〉_〈text〉`** で 1 つずつ | `パスワードが一致しない場合_システムはエラーメッセージを表示する` |
| `goals` | `goals` の各ステップを **`〈condition〉_〈text〉`** で 1 つずつ | `パスワードが一致した場合_システムはトップ画面を表示する` |
| 引数 | そのステップの `path` に含まれる Entity | `{ アカウント: Account }`（Entity がなければ `Empty`） |

**分岐のステップの key（`alternatives` / `goals`）:**

- 1 ステップ = 1 key。`condition` と `text` を 1 セットにして `_` でつなぐ（`condition` に「場合」などは足さない。書いたまま使う）。
- 1 つの分岐にステップが複数あるときは、ステップごとに `〈condition〉_〈text〉` を書く（どれも同じ `condition` が付く）。
- `condition` がない（空の）ときは `text` だけ。
- `goals` が 1 つもないときは、基本フローの最後のステップの `text` を `goals` にも入れる（基本フロー自体の結末として 1 テストにするため）。

**テストで参照する名前（1 テスト = 1 分岐）:** 各分岐の**最後のステップ**の key（`goals` は `goals` から、`alternates` は `alternatives` から）。
同じ `condition` でステップが違えば key も違うので、同じ文章のステップ（例: リトライダイアログを表示する）が複数の分岐にあっても重複しにくい。

**引数（Entity）:**

- **Entity の型は生成しない。呼び出し元のアプリにある型を import して使う。** 本物のモデルはアプリ側にあるので、yaml に項目を書くと二重管理になるため（古い yaml の `fields` は無視する）。
- 型名はカタログの `type`（省略時は Entity の ID）。
- import 元はカタログの `from`、なければ `sujigaki.config.yaml` の `gen.code.entities.from`（§6.2）。
  - TypeScript: モジュール名（`@acme/domain` など）はそのまま使う。`./` `../` で始まるときはプロジェクトのルートからのパスとみなし、Scenes 型のファイルからの相対パスに直す（`./src/domain` → `../../domain`）。
  - Java: パッケージ名（`com.example.app.domain` → `import com.example.app.domain.Account;`）。
  - 同じ import 元の型は 1 行にまとめる（TS）。
- import 元がどこにも書かれていない Entity は import しない。型が見つからないコンパイルエラーで気づける（生成は止めない）。
- 引数名には Entity の**ラベル**（自然言語）を使う。
- 引数は yaml の `path` から決まるので、生成物を手で書き換える必要はない（＝上書きされても困らない）。

**型の中にコメントは出さない。** key が yaml の文章そのものなので、ステップ ID や分岐元などの説明は付けない（yaml と図の md を見ればわかる）。ファイル先頭の「生成物であること・生成元」のコメントだけ残す。

**key の正規化:** ステップの文章をそのまま key・識別子にする。識別子に使えない文字（`、` `。` 空白・記号など）は `_` に置き換える。同じグループ内で重複したら末尾にステップ ID を付ける（R9）。

TypeScript:

```ts
// generated/scenes/LoginScenes.ts（毎回上書き・コミットしない）
import type { Empty } from "@sujigaki/runtime";
import type { Account } from "../../domain";   // gen.code.entities.from: ./src/domain

export type LoginScenes = {
  basics: {
    会員はログイン画面でIDとパスワードを入力し_ログインボタンを押す: Empty
    システムはアカウントを検索し_パスワードを照合する: { アカウント: Account }
  }
  alternatives: {
    パスワードが一致しない場合_システムはエラーメッセージを表示する: Empty
  }
  goals: {
    パスワードが一致した場合_システムはトップ画面を表示する: Empty
  }
}
```

Java（日本語の識別子を使う）:

```java
// build/generated-sources/sujigaki/.../scenes/LoginScenes.java（毎回上書き・コミットしない）
package com.example.member.scenes;

import com.example.member.domain.Account;   // gen.code.entities.from: com.example.member.domain

public interface LoginScenes {
  interface Basics {
    void 会員はログイン画面でIDとパスワードを入力し_ログインボタンを押す();
    void システムはアカウントを検索し_パスワードを照合する(Account アカウント);
  }
  interface Alternatives {
    void パスワードが一致しない場合_システムはエラーメッセージを表示する();
  }
  interface Goals {
    void パスワードが一致した場合_システムはトップ画面を表示する();
  }
  final class Tests {   // テストから参照する名前（goals / alternatives の key）
    private Tests() {}
    public static final String パスワードが一致した場合_システムはトップ画面を表示する = "パスワードが一致した場合_システムはトップ画面を表示する";
    public static final String パスワードが一致しない場合_システムはエラーメッセージを表示する = "パスワードが一致しない場合_システムはエラーメッセージを表示する";
  }
}
```

**生成物の層:**

| 層 | 中身 | 既存ファイル | コミット |
|---|---|---|---|
| 毎回上書き層 | Scenes 型 | 常に上書き | しない |
| 雛形層 | テスト雛形 (§5.3)・実装スタブ（任意） | 既定はスキップ (§6.1) | する |

**実装スタブ（任意・既定オフ）:** 実装の形は縛らないのが基本。欲しいチームだけ `gen.code.stubs: true` で、Controller ごとのクラス雛形（Basics / Alternatives の各ステップをメソッドとして持つ）を出す。形はテンプレートで決める（同梱サンプル spring-boot / nestjs など、§5.5）。

### 5.3 テスト雛形

**対象フレームワーク: Vitest (TypeScript) / JUnit 5 (Java)。**

| 言語 | 既定 | 理由 |
|---|---|---|
| TypeScript | Vitest | 高速・設定が少ない・`test.todo` あり。Jest と API 互換なので Jest テンプレートも派生しやすい |
| Java | JUnit 5 (＋ AssertJ / Mockito) | 事実上の標準。`@Nested` でグループを表現できる |

- **シナリオを最初から最後まで通る「ルート」1 つにつき 1 テスト。** 「ここを通って、この条件で分かれて、戻ってここに入り、ここに出て終わる」を 1 本のテストにする。
- **ルートの数え方**（`basics` の最初のステップから始めて、終わりまでたどる）:
  - ステップから分岐（そのステップが分岐元）があれば、それぞれの分岐に進む。
  - 分岐があるステップから、同じフローの次のステップへ**そのまま進むのは、図にその線があるときだけ**（例: `B3` から `B4` への線がなければ、`B3` では必ずどれかの分岐に進む）。分岐がなければ次のステップへ進む。
  - フローの最後で `rejoin` があれば、戻り先のステップから続ける。なければそこで終わり（= 1 ルート）。
  - フローの最後のステップに分岐があれば、どれかの分岐に進む（そこでは終わらない）。`goals` があるときは、基本フロー自体では終わらない。
  - 同じルートの中で同じ分岐は 1 回だけ通る（`rejoin` で前に戻っても無限に回らない）。
  - 分岐元がわからない分岐（R4）は、どこからも入れないのでルートを作らない。
  - ルートの数に上限は設けない。
- **入れ子:** いちばん外の `describe` = UC（`〈id〉 〈name〉`）。その中に、ルートで通った分岐の `condition` の順に `describe` を入れ子にし、いちばん内側に `it`。
  - `it` の名前 = ルートが終わったフローの最後のステップの key（`〈condition〉_〈text〉`。§5.2）。最後に通った分岐で終わるときは、その `condition` は `it` の名前に入るので `describe` にしない。
  - **1 つの `describe` に `it` は 1 つだけ。** 同じ条件のあとに終わり方が複数あるときは、同じ名前の `describe` を並べて、それぞれに `it` を 1 つずつ入れる（1 つの `describe` が 1 つのルートの終わりを表すように）。
  - 同じ `describe` の中では `it` を先、`describe` を後。並び順は yaml に書いた順。
- **コメントは出さない。** 手順は yaml と図に書いてあるため。
- `it` の中身は空で生成する（呼び出し元が書く）。空のテストは**成功**扱いになるので、未実装を件数で見たいときは `it.todo` に変える（テンプレートで切り替えられる。§5.5）。
- **テストの名前は Scenes 型から参照する**（TS は `s.it` の引数の型、Java は `Tests` の String 定数。アノテーションの値には総称型の enum を使えないため定数にする）。yaml が変わって再生成すると、古い名前のテストが**コンパイルエラー**になる。Phase 2 を待たずに仕様とテストのズレがわかる。

例（UC-001 アプリを起動する。ルートは 10 本）:

```ts
// tests/LaunchScenes.test.ts（初回のみ生成・コミットする）
import { describe } from "vitest";
import { scenes } from "@sujigaki/runtime/vitest";
import type { LaunchScenes } from "../src/generated/scenes/LaunchScenes";

const s = scenes<LaunchScenes>();

describe("UC-001 アプリを起動する", () => {
  describe("初回起動の場合", () => {
    s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});

    describe("udidなし", () => {
      s.it("通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する", () => {});

      describe("udidが取得できた場合", () => {          // 保存して G1-1 に戻る
        s.it("udidがある場合_不正アプリを使用しているか確認する", () => {});
      });
    });

    describe("udidなし", () => {                        // it は 1 つずつ。同じ名前の describe を並べる
      s.it("予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する", () => {});
    });

    describe("udidなし", () => {
      s.it("その他のエラーが発生した場合_共通通信エラーを処理するユースケースを呼び出す", () => {});
    });
  });

  describe("二回目以降の起動の場合", () => {
    // 初回起動の場合と同じ形（B4 に戻ってからは同じルート）
  });
});
```

読み方: `初回起動の場合 > udidなし > 通信結果の取得に失敗した場合_…` = 「起動 → 初回起動なので何もせず B4 へ戻る → UDID がないので取得する → 通信に失敗してリトライダイアログを出して終わる」。

実装: `src/generators/code/`（yaml → 生成用のデータ → テンプレートで Scenes 型・テスト雛形。§5.5）。ゴールデンテストは `tests/codegen/golden.mjs`（`cases/*.yaml` → `expected/`）。

```java
// src/test/java/.../LaunchScenesTest.java（初回のみ生成・コミットする）
@DisplayName("UC-001 アプリを起動する")
class LaunchScenesTest {

  @Nested @DisplayName("初回起動の場合")
  class 初回起動の場合 {
    @Test @Goal(LaunchScenes.Tests.udidがある場合_不正アプリを使用しているか確認する)
    void udidがある場合_不正アプリを使用しているか確認する() {}

    @Nested @DisplayName("udidなし")
    class udidなし_1 {   // Java はクラス名が重複できないので連番を付ける（表示名は同じ）
      @Test @Goal(LaunchScenes.Tests.通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する)
      void 通信結果の取得に失敗した場合_アプリはリトライダイアログを表示する() {}
    }

    @Nested @DisplayName("udidなし")
    class udidなし_2 {
      @Test @Goal(LaunchScenes.Tests.予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する)
      void 予期せぬエラーが発生した場合_アプリはリトライダイアログを表示する() {}
    }
    // …
  }
  // …
}
```

**生成するだけ。調整は呼び出し元が行う。** Scenes 型・テスト雛形も、ロバストネス図と同じく「yaml から決まるものを出す」ところまでを受け持つ。中身が空のテストにするか `todo` にするか、`describe` の書き方、フレームワークの流儀などは、呼び出し元がテンプレート（§5.5）や生成後の手直しで決める。

**未テストの報告は MVP から外す（Phase 2）。** テストの形はテンプレート次第で変わり、同じ `it` 名が複数のルートに出るため、名前だけでは抜けを判定できない。既存 UC にフローを足したときは、`--dry-run`（§6.1）で新しい雛形との差分を見て、呼び出し元が足す。

**ランタイムライブラリ（言語ごとに小さく提供）:**

| 言語 | パッケージ | 中身 |
|---|---|---|
| TypeScript | `@sujigaki/runtime` | `Empty` 型、`scenes<S>()`（`it` / `it.todo` を型付きで提供。Vitest 用は `/vitest`） |
| Java | `sujigaki-runtime` (Maven) | `@Goal` アノテーション |

### 5.4 ドキュメント

ユースケース記述書 (Markdown) ＋ 図の埋め込み ＋ goal 一覧。レビュー用。

### 5.5 テンプレートのカスタマイズ

テスト雛形・実装スタブのテンプレートは、プロジェクト側で差し替えられる。
チームのアーキテクチャ・命名・テストの書き方に合わせるためで、**フレームワーク対応 (Spring / NestJS 等) もこの仕組みで行う**。
既定で使われるのはフレームワーク非依存の最小テンプレートで、フレームワーク用は**サンプルテンプレート**として同梱する（下記）。

**差し替えの対象:**

| 層 | 差し替え | 理由 |
|---|---|---|
| 雛形層（テスト雛形・実装スタブ） | **主な対象**。自由に差し替えてよい | 生成後は人のコードになるため、形が変わっても他の機能に影響しない |
| 毎回上書き層（Scenes 型） | 可能だが**自己責任** | テストの型による結び付け・Phase 2 の `check` が前提とする形を崩すおそれがある。互換性はツール側で保証しない |

毎回上書き層のテンプレートを差し替えている場合、`suji gen` は実行時に warning を出す。

**配置と解決順:**

```
.sujigaki/templates/                ← プロジェクトのテンプレート（コミットする）
  code/typescript/scenes.ts.eta   ← 置いたファイルだけが同梱版より優先される
  code/java/scenes.java.eta
  code/java/controller-stub.java.eta
  test/vitest/scenes-test.ts.eta
  test/junit5/scenes-test.java.eta
```

同梱の既定テンプレートは `src/generators/{code,test}/templates/…`（§9）。エンジンは **Eta**（`<% %>` で JavaScript が書ける。EJS と同じ書き方）。

1. `.sujigaki/templates/`（プロジェクト）
2. `sujigaki.config.yaml` の `templates.extends` で指定した共有テンプレート（社内 npm パッケージ等）
3. ツール同梱の既定テンプレート

- **ファイル単位 / パーシャル単位で上書き**できる。一式をコピーする必要はなく、変えたいものだけ置けば残りは同梱版が使われる（同梱版の改善を受け取り続けられる）。
- テンプレートに渡す**コンテキスト（変数の構造）はバージョン付きで公開**する。互換性を壊す変更は major バージョンでのみ行う。

**生成は 2 段に分ける:** `yaml → 生成用のデータ（コンテキスト）→ テンプレート → .ts / .java`。
ルートの数え方・key の作り方・入れ子の整え方は**データを作る側（suji 本体）**が決め、テンプレートは書き出すだけにする。テンプレートを差し替えてもルールは崩れず、言語・フレームワークの追加はテンプレートだけで済む。

**コンテキスト（version 1）:**

```yaml
version: "1"
source: scenarios/usecases/UC-001-template.yaml
uc:      { id: UC-001, name: アプリを起動する, controller: Launch }
scenes:
  name: LaunchScenes
  groups:                       # §5.2 のグループ。各項目は 1 ステップ
    basics:       [{ key: ユーザはアプリを起動する, stepId: B1, flowId: basics, args: [] }, …]
    alternatives: [{ key: 初回起動の場合_何もしない, stepId: A1-1, flowId: A1, args: [] }, …]
    goals:        [{ key: udidがある場合_不正アプリを使用しているか確認する, stepId: G1-1, flowId: G1, args: [] }, …]
                  # args: [{ name: サービス情報, type: ServiceData }]（path の Entity。name はラベル、type はアプリ側の型名）
  tests: [初回起動の場合_何もしない, …]   # テストから参照できる名前（alternatives → goals の key）
  entities: [{ id: ServiceData, label: サービス情報, type: ServiceData, from: ./src/domain }]   # args で使う Entity
  imports:  [{ from: ../../domain, types: [ServiceData, UserData] }]   # import 元ごとにまとめ、TS の相対パスは解決済み
  importFromTest: ../src/generated/scenes/LaunchScenes   # TS のみ: テスト雛形から Scenes 型を import するパス（出力先の設定から決める）
testTree:                       # §5.3 のルートを入れ子にしたもの（1 つの describe に it は 1 つに整え済み）
  name: UC-001 アプリを起動する
  its: []
  children:
    - { name: 初回起動の場合, its: [udidがある場合_…], children: [...], nth: 1, sameNameCount: 1 }
                  # nth / sameNameCount: 同じ名前の describe が並ぶときの番号と数（Java のクラス名の連番用）
options: { package: com.example.app }   # Java のみ
ident(text)    # 関数: 識別子に使えない文字を _ に置き換える
```

**サンプルテンプレート（同梱）:**

| サンプル | 言語 / テスト | 内容 |
|---|---|---|
| `spring-boot` | Java / JUnit 5 | 実装スタブを `@Service`（`LoginScenes.Basics` / `Alternatives` を実装）、入口を `@RestController` にする。テストは `@ExtendWith(MockitoExtension.class)` |
| `nestjs` | TypeScript / Vitest | 実装スタブを `@Injectable()`、入口を `@Controller()` にする。テストは `Test.createTestingModule` で組み立てる |

- サンプルは**既定では使われない**。次のどちらかで使う。
  - `sujigaki.config.yaml` の `templates.extends: builtin:spring-boot` で丸ごと使う（同梱版として更新を受け取れる）
  - `suji templates export --sample spring-boot` で `.sujigaki/templates/` にコピーし、自分たちの流儀に書き換える出発点にする
- サンプルは雛形層のテンプレートだけを差し替え、毎回上書き層は既定のまま使う。
- サンプルは「テンプレートの書き方の見本」も兼ねる。

**CLI:**

```
suji templates list   -l java                  # 使えるテンプレートと上書き状況（project / shared / builtin / sample）
suji templates export -l java controller-stub  # 同梱版を .sujigaki/templates/ にコピーして編集を始める
suji templates export --sample spring-boot     # サンプル一式を .sujigaki/templates/ にコピー
suji templates diff                            # 上書き版と同梱版の差分（ツール更新後の確認用）
```

---

## 6. CLI

```
suji init                        # scenarios/ の雛形 (§3.3) と sujigaki.config.yaml・JSON Schema 設定を作成
suji gen       scenarios/        # まとめて: validate → diagram → gen code → gen test（ふだんはこれだけ）
suji validate  scenarios/        # 入力チェック (§4)。--strict で error があれば終了コード 1
suji diagram   scenarios/        # ロバストネス図
suji gen code  scenarios/        # Scenes 型（＋ 実装スタブ: 設定で有効にした場合。M5）
suji gen test  scenarios/        # テスト雛形
suji gen docs  scenarios/        # M5
suji templates list|export|diff  # テンプレートのカスタマイズ (§5.5)。M5
# Phase 2
suji extract   src/ -o scenario.extracted.yaml   # コードから逆生成
suji check     scenarios/ src/                   # spec とコードの依存関係のズレ検出
```

入力にはディレクトリ（ルートの `sujigaki.yaml` を探す）、ルートファイル、単一の yaml ファイル（3.1 の形式）のどれでも指定できる。省略すると設定の `input`（既定 `scenarios/`）。
言語・出力先・テンプレート・規則の有効/無効・既存ファイルの扱いは `sujigaki.config.yaml` に書く（§6.2）。
CLI の `-l` 等はその回だけ設定を上書きする用途で、普段は指定しない。**出力先は設定ファイルだけで決める**（出力先の中のファイルの置き方は固定なので、CLI の `-o` は設けない）。

**共通のオプション:**

| オプション | 内容 |
|---|---|
| `-c, --config <file>` | 設定ファイル。既定はカレントディレクトリの `sujigaki.config.yaml`（なければ既定値だけで動く）。設定の中のパスは設定ファイルのあるディレクトリ（プロジェクトのルート）から、CLI で指定したパスはカレントディレクトリから |
| `-l, --lang typescript\|java` | `gen code` / `gen test` の言語（`ts` も可）。テストのフレームワークはその言語の既定（vitest / junit5）になる |
| `--uc <ID>` | `diagram` / `gen code` / `gen test` を 1 ユースケースだけにする |
| `--format mermaid\|plantuml` | `diagram` の図の形式 |
| `-h, --help` / `-v, --version` | |

- **終了コード:** 0 = 成功、1 = `validate --strict` / `gen --strict` で入力の誤りがある、2 = コマンドの誤り（§4）。
- `diagram` / `gen` は入力の誤りがあっても書き出し、最後に件数だけを出す（詳細は `suji validate` と図の md）。
- controller のない UC（R7）は Scenes 型の名前を作れないので、`gen` ではその UC だけスキップして知らせる。

**`suji gen`（まとめて実行）:** 入力チェック → 図 → Scenes 型 → テスト雛形を順に行う。

- 入力と設定は 1 回だけ読み、書き出すファイルを全部決めてから書く。コマンドの誤りなら何も書かずに止める（終了コード 2）。
- 入力の誤りは `suji validate` と同じ形で全部出し、生成は最後まで行う。`--strict` を付けると、生成したうえで終了コード 1 にする。
- オプションは個別のコマンドと同じ: `-l`・`--uc`・`--strict`・`--dry-run`・`--force [--yes]`・`--skip-existing`・`-c`。図の形式は設定（`gen.diagram.format`）で決める。
- 最後に 1 行でまとめる（例: `図 2 / Scenes 型 2 / テスト雛形 0（skipped 2） / 入力の誤り 0 件`）。
- `gen` のあとがサブコマンド（`code` / `test` / `docs`）でなければ、入力のパスかオプションとして読む。どちらでもない言葉（`gen cdoe` など）はコマンドの誤り。

**出力するファイル**（出力先の中のフォルダ分けは、いまは固定。テンプレートで変えられるようにするのは M5）:

| | TypeScript | Java |
|---|---|---|
| Scenes 型 | `〈gen.code.out.generated〉/scenes/〈Name〉.ts` | `〈gen.code.out.generated〉/〈package のディレクトリ〉/scenes/〈Name〉.java` |
| テスト雛形 | `〈gen.test.out〉/〈Name〉.test.ts` | `〈gen.test.out〉/〈package のディレクトリ〉/〈Name〉Test.java` |
| 図 | `〈gen.diagram.out〉/〈UC の id〉.md` | 同左 |

TS のテスト雛形は、Scenes 型をテスト雛形からの相対パスで import する（コンテキストの `scenes.importFromTest`。§5.5）。

**`suji init`:** カレントディレクトリに次を作る。既にあるファイルは上書きせず「skipped (exists)」と出す。言語は `-l` で指定する（なければ聞く。聞けない環境では typescript）。

| 作るもの | 中身 |
|---|---|
| `scenarios/` | §3.3 の構成のテンプレート（`examples/template/scenarios/` をコピー） |
| `sujigaki.config.yaml` | 選んだ言語の既定値入り（§6.2） |
| `.vscode/settings.json` | `yaml.schemas` で Schema を割り当てる（§3.5）。既にあれば書き換えず（コメントを壊さないため）、足す設定を表示する |
| `.gitignore` | 生成物の行を追記する（TS: `/src/generated/`・`/build/sujigaki/`、Java: `/build/`）。既にある行は足さない |

### 6.1 既存ファイルの扱い（再生成の制御）

`gen code` / `gen test` が出力するファイルは 2 種類あり、既存ファイルの扱いを分ける。

| 種類 | 例 | 既存ファイルがあるとき |
|---|---|---|
| 毎回上書き層 | Scenes 型 | 常に上書き（オプションに関係なく） |
| 雛形層（手で編集する） | テスト雛形・実装スタブ（任意） | オプションで制御（既定はスキップ） |

雛形層のオプション:

| オプション | 動作 |
|---|---|
| (既定) `--skip-existing` | 既存ファイルはスキップし、**新しく増えた UC の分だけ**作成する。既存 UC に増えたルートは、`--dry-run` で差分を見て手で足す (§5.3) |
| `--force` | 既存ファイルも含めて**一括で作り直す**（手の変更は消える。実行前に対象ファイル一覧を表示し確認、`--yes` で確認省略。確認できない環境（CI など）で `--yes` がなければ終了コード 2 で止める） |
| `--dry-run` | 書き込みはせず、作成 / スキップ / 上書きされるファイルの一覧を出す。スキップする既存のテスト雛形が新しい雛形と違えば、その差分（unified 形式）も出す |

```
suji gen test scenarios/              # 新規分だけ作成（既存はスキップ）
suji gen test scenarios/ --dry-run    # 何が起きるか確認
suji gen test scenarios/ --force      # 雛形を一括で作り直す
```

- 既定値は `sujigaki.config.yaml` の `gen.existing: skip | force` でも設定できる（CLI 指定が優先）。
- スキップしたファイルは、実行結果に「skipped (exists)」として件数と一覧を出す。
- 毎回上書き層は**コミットしない**ため、ビルド前に `suji gen code` を実行する（npm の `prebuild`、Gradle / Maven のタスクに組み込む）。

### 6.2 設定ファイル（sujigaki.config.yaml）

**出力先は層ごとに設定ファイルで指定する。** 理由:

1. 層ごとに置き場所が違う（Java なら上書き層 `build/generated-sources/sujigaki/`、テスト `src/test/java/`、実装スタブ `src/main/java/`）。`-o` 1 つでは表せない。
2. 生成コード間の import（テスト → Scenes 型、実装スタブ → Scenes 型）を正しく出すには、全層の場所が分かっている必要がある。
3. Java はパッケージ名がディレクトリ構成と一緒に決まる。

```yaml
# sujigaki.config.yaml
input: scenarios/

gen:
  existing: skip                # skip | force (§6.1)
  code:
    lang: java                  # typescript | java
    package: com.example.member # Java のみ
    stubs: false                # 実装スタブを出すか（既定 false、§5.2）
    entities:
      from: com.example.member.domain   # Entity の型の import 元（アプリ側。TS はモジュール or "./" で始まるプロジェクトからのパス）。§5.2
    out:
      generated: build/generated-sources/sujigaki   # 毎回上書き層（コミットしない）
      stubs: src/main/java                      # 実装スタブ（stubs: true のときのみ。コミットする）
  test:
    framework: junit5           # vitest | junit5
    out: src/test/java          # テスト雛形（コミットする）
  diagram:
    format: mermaid             # mermaid | plantuml（md に埋め込む図。§5.1）
    out: build/sujigaki/diagrams    # コミットしない
  docs:
    out: build/sujigaki/docs        # コミットしない

templates:
  extends: builtin:spring-boot  # 任意 (§5.5)

rules:
  R8: off                       # info の表示の有効/無効 (§4)。切り替えられるのは info（R8・R9）だけ
```

**既定値**（設定を省略した場合。言語の慣習に従う）:

| 項目 | TypeScript | Java |
|---|---|---|
| `gen.code.out.generated` | `src/generated` | `build/generated-sources/sujigaki` |
| `gen.code.out.stubs` | `src/` | `src/main/java` |
| `gen.test.out` | `tests/` | `src/test/java` |
| `gen.diagram.out` / `gen.docs.out` | `build/sujigaki/diagrams` / `build/sujigaki/docs` | 同左 |

- 出力先の**中のフォルダ分け**（`scenes/` や、Spring 流の `service/`・`controller/` など）はテンプレート側で決める（§5.5。M5。いまは §6 の表のとおり固定）。設定ファイルは層ごとの「根っこ」だけを持つ。
- 設定ファイルは `schema/0.1/config.schema.json` でチェックする。知らない項目・使えない値はコマンドの誤り（終了コード 2、項目ごとに出す）。`gen.code.lang` と `gen.test.framework` の組み合わせ違い（typescript と junit5 など）も同じ。
- `rules` で切り替えられるのは info の規則（R8・R9）だけ。error の規則を書くとコマンドの誤り。
- まだない機能の設定: `templates.extends` はコマンドの誤り（M5）。`gen.code.stubs: true` は「まだ生成しない」と知らせて続ける。
- `suji init` は言語を聞いて、既定値入りの `sujigaki.config.yaml` を作る。
- TS で `src/generated` を使う場合は `.gitignore` に追加する（`suji init` が追記する）。Java の `build/` は通常すでに無視されている。
- CLI 引数は設定より優先する（`-l` / `--force` 等）。その回だけの上書き用。出力先を変える CLI 引数はない。

---

## 7. Phase 2: コード → シナリオ (逆方向)

Scenes 方式により、**仕様とテストのズレ**は MVP の時点で型（コンパイルエラー）で検知できる（名前が消えた・変わったテストがエラーになる）。テストの抜けの報告は Phase 2。
Phase 2 では、残る**仕様と実装の依存関係のズレ**と、コードからの逆生成を扱う。

完全な静的解析でロバストネス要素を推定するのは精度が出ないので、**アノテーション方式**にする。

```ts
@Control("Authenticate")
export class Authenticate {
  constructor(private accounts: AccountRepository) {}   // → Control–Entity エッジ
}
```

- 抽出: アノテーション付きクラス ＋ 依存（コンストラクタ注入・import）からエッジを推定 → IR。
- `check`: spec の IR と code の IR を比較し、「spec にあるがコードにない要素」「規則違反の依存（Boundary が Entity を直接使用 など）」を報告。CI に組み込める。

---

## 8. 技術選定（提案）

| 項目 | 選定 | 理由 |
|---|---|---|
| 実装言語 | TypeScript (Node) | Mermaid・JSON Schema・ts-morph(逆解析) のエコシステムが揃う |
| YAML | `yaml` パッケージ | 行番号付きでエラー位置を出せる |
| スキーマ検証 | JSON Schema + Ajv | エディタ補完と共用できる |
| テンプレート | Eta | 言語追加をテンプレートだけで済ませる。`<% %>` で JavaScript が書け、入れ子の出力も書きやすい |
| 生成対象 (コード) | TypeScript / Java（Scenes 型） | フレームワーク非依存 |
| 生成対象 (テスト) | Vitest / JUnit 5 | 各言語の定番 |
| ランタイム | `@sujigaki/runtime` (npm) / `sujigaki-runtime` (Maven) | 型付きの goal 参照 (§5.3) |
| テスト参照の読み取り | ts-morph (TS) / JavaParser (Java) | 未テストの報告・逆解析（どちらも Phase 2） |

## 9. ディレクトリ構成（案）

```
sujigaki/
  schema/0.1/{usecase,elements,root,config}.schema.json   # §3.5
  src/
    cli.ts          # suji コマンドの入口（package.json の bin）
    cli/            # コマンド定義（main.ts）、validate / diagram / gen の中身（generate.ts）、init.ts、引数（args.ts）、差分（diff.ts）
    config.ts       # 設定ファイルの読み込み・チェック・既定値 (§6.2)
    parser/         # yaml → IR
    ir/             # 型定義（Project, UseCase, Element, Flow, Step）、UC ごとの解釈（分岐元・path の展開）、Scenes の key
    validator/      # 入力チェック (§4)
    generators/
      diagram/{mermaid,plantuml}
      code/templates/{typescript,java}     # Scenes 型・実装スタブ
      test/templates/{vitest,junit5}
      samples/{spring-boot,nestjs}         # 同梱サンプルテンプレート (§5.5)
      docs/
    coverage/       # テスト中の名前の読み取り（未テストの報告。Phase 2）
    extractor/      # Phase 2
  runtime/
    typescript/     # @sujigaki/runtime
    java/           # sujigaki-runtime
  examples/
    template/        # TS の例（scenarios/ は §3.3 の構成のテンプレート。Java の例もこれを入力にする）
    template-java/   # Java の例
  tests/
    diagram/        # §5.1 の生成ルールのゴールデンテスト（cases/*.yaml → expected/*.mmd）
    codegen/        # §5.2〜5.5 のゴールデンテスト（cases/*.yaml → expected/<ケース>/、examples の生成物）
    validator/      # §4 の入力チェックと Parser のゴールデンテスト（cases/ → expected/*.txt）
    cli/            # §6 の CLI のテスト（init・例の生成し直し・既存ファイルの扱い・終了コード）
    schema/         # §3.5 の JSON Schema のテスト（valid/・invalid/）
```

## 10. マイルストーン

生成のルールはゴールデンテスト（`tests/diagram`・`tests/codegen`）で固めてある。最初は参照実装（スクリプト 2 本）で固め、M2 で本体（`src/`）に移した。

1. **M1: JSON Schema**（済） — §3.5。yaml を書く人がエディタで補完・チェックを受けられる
2. **M2: 本体の土台と参照実装の移植**（済） — IR・Parser・Validator（§4）。図とコード生成のルールを参照実装から移し、ゴールデンテストが本体の出力で通る
   - 先にコード生成（Scenes 型・テスト雛形）のゴールデンテストを足してから移した（ルールが移植中に変わらないように）。参照実装は移植後に削除
   - CLI ができるまでは仮のコマンド（`scripts/dev.mjs`）を使っていた。M3 で削除
3. **M3: CLI**（済） — `suji init` / `validate` / `diagram` / `gen code` / `gen test`、設定ファイル（§6）。`suji init` は `.vscode/settings.json` の Schema 割り当ても書く
   - 例（`examples/`）の生成物（UC-000・UC-001 の Scenes 型・テスト雛形）は見本としてコミットしておく。`npm run test:examples` は先に `suji gen code` でフォルダ内の Scenes 型を上書きしてから tsc・vitest を通す。コミット済みのものと同じになることは `tests/codegen`・`tests/cli` で確かめる
   - `gen docs`・`templates`・`templates.extends`・実装スタブは M5
4. **M4: ランタイムと例** — `@sujigaki/runtime`・`sujigaki-runtime`。TS・Java の例をビルドしてテストまで通す（Java は JDK のある環境で確認）
5. **M5: ドキュメント生成・テンプレートのカスタマイズ（`suji templates`）・実装スタブ（任意）** — なくても使えるので後回し
6. **M6 (Phase 2)**: 未テストの報告・extract・check

公開（README・LICENSE・npm / Maven への公開・CI）はこのリポジトリでは行わない。別の環境で行うための手順を §12 に残す。

## 11. 未決事項

- [x] 生成するコードの対象言語・フレームワーク → **TypeScript / Java（フレームワーク非依存）、テストは Vitest / JUnit 5**
- [x] フレームワーク用テンプレート（Spring / NestJS 等）をサンプルとして同梱するか → **同梱する（spring-boot / nestjs、既定では使わない §5.5）**
- [x] 1 ファイルに複数ユースケースか、1 UC = 1 ファイルか → **1 UC = 1 ファイル ＋ ドメイン別の共有カタログ（§3.3）**
- [x] コード生成の中心 → **Scenes 型（仕様の型宣言）。実装スタブは任意（§5.2）**
- [x] Scenes の単位 → **1 UC = 1 Controller = 1 Scenes 型（`controller` で名前を指定）**
- [x] テンプレートエンジンとテンプレートの拡張子 → **Eta、`.eta`（§5.5）**
- [x] 代替フローの粒度（例外フローを分けるか） → **戻る寄り道は `alternates`、分岐して終わる結末（成功・失敗）は `goals`（§3.2）**
- [x] Entity の型 → **生成しない。アプリ側の型を import する（§5.2）**
- [x] テストの単位 → **ルート 1 本 = 1 テスト（§3.2 / §5.3）**。以前の「1 ゴール = 1 テスト」は廃止
- [x] 図の出力 → **md だけ。** `.mmd`・`.html`・`.puml`・画像（SVG など）は作らない。md の Mermaid を GitHub などでそのまま表示し、レビューは md で完結させる（§5.1）。`gen.diagram.format` は `mermaid` | `plantuml`
- [x] warning → **出さない。** Validator の重大度は error と info だけ（§4）。他 UC のローカル要素の参照は R3 の error
- [x] 日本語識別子を使えない環境（コーディング規約・ツールの制約）向けの代替 → **対応しない**（必要ならテンプレートで調整する §5.5）
- [x] 名前 → **Sujigaki（筋書き ＝ シナリオ）**。旧名 OpenScenario は ASAM の自動運転規格「OpenSCENARIO」と衝突するため変更。CLI は `suji`、npm は `sujigaki` / `@sujigaki/runtime`、Java は `io.sujigaki`（Maven Central の名前空間は公開時にドメインか `io.github.*` で確保する）
- [x] カタログの Entity の `from` は 1 つの文字列で、TS（モジュール名・パス）と Java（パッケージ名）の両方には使えない → **言語ごとには分けない。** カタログの `from` は書かなければ使わない（`gen.code.entities.from` を使う）だけなので、必要な言語で書けばよい（§5.2。ゴールデンテストの CG08 は TS だけ）
- [x] 分岐のあるステップの次のステップへは「図に線があるときだけ」進む（§5.3）ため、`path` で線を書かないと、分岐から戻った後に進めずルートが 0 本になる（`tests/codegen` の CG04） → **いまはこのまま**（知らせる仕組みは作らない）
- [x] key の正規化（§5.2）が識別子にならない文章がある: 数字で始まる文章や `〜` `→` などの記号は、TS の Scenes 型がコンパイルエラーになる（参照実装は置き換える文字を列挙している） → **いまはこのまま**（コンパイルエラーで気づける。ゴールデンテストには入れない）

## 12. 公開の手順（別の環境で行う）

このリポジトリでは公開作業をしない。公開する環境で、本体（M2〜M4）ができてから以下を行う。

### 12.1 名前の確保

| 対象 | 名前 | 2026-12-18 時点 |
|---|---|---|
| GitHub（org またはリポジトリ） | `sujigaki` | 空き |
| npm（CLI） | `sujigaki`（コマンド名は `bin` で `suji`） | 空き（`suji` は使用中） |
| npm（ランタイム） | `@sujigaki/runtime`（npm の org `sujigaki` を作る） | 空き |
| Maven Central | groupId `io.sujigaki`（ドメイン `sujigaki.io` の所有確認が必要）。取らない場合は `io.github.<アカウント>` | 未確認 |
| JSON Schema の URL | Schema の `$id` は `https://sujigaki.dev/schema/0.1/…` を仮置き。ドメインを取らない場合は GitHub の raw URL か SchemaStore への登録に書き換える | 未確認 |

### 12.2 リポジトリに足すもの

- [ ] **README**: 1 行の説明（ユースケースの筋書きから図・型・テスト雛形を作る）、5 分で試せる手順（`npx sujigaki init` → yaml を書く → `suji diagram` → `suji gen code` / `gen test`）、生成物の例（図・Scenes 型・テスト）、設計書へのリンク
- [ ] **LICENSE**（MIT か Apache-2.0。ランタイムを利用者のコードに組み込むので、どちらでも可）
- [ ] **CHANGELOG**、バージョンの付け方（CLI・ランタイム・Schema のバージョンの対応。yaml の `sujigaki: 0.1` は Schema のバージョン）
- [ ] **CONTRIBUTING**（ゴールデンテストの更新手順: ルールを変えたら `--update` で expected を作り直し、差分をレビューする）
- [ ] `package.json`（CLI: `bin: { "suji": … }`、同梱するもの: テンプレート・Schema）、ランタイムの `package.json`、Java ランタイムの `pom.xml` / `build.gradle`

### 12.3 CI

- [ ] 図・コード生成のゴールデンテスト（`tests/diagram`・`tests/codegen`）
- [ ] Schema のテスト（`tests/schema/validate.mjs --all`）
- [ ] 例のビルド: `examples/template`（tsc・vitest）、`examples/template-java`（JDK で compile・JUnit）
- [ ] タグを打ったら npm / Maven Central に公開

### 12.4 公開前の確認

- [ ] 例の yaml・設計書に、社内の名前や個人の情報が残っていないか
- [ ] `examples/` の生成物（`build/`・`src/generated/`）をコミットしない設定（`.gitignore`）
