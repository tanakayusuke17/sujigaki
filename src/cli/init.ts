// suji init: scenarios/ の雛形（§3.3）・sujigaki.config.yaml・JSON Schema の割り当て（§3.5）・.gitignore（§6.2）。
// 既にあるファイルは上書きしない（作ったもの・スキップしたものを一覧で出す）
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_FRAMEWORK, DEFAULT_OUT, CONFIG_FILE } from "../config.js";
import type { Lang } from "../generators/code/context.js";
import { PACKAGE_ROOT } from "../paths.js";
import type { Io } from "./generate.js";

/** 雛形の元: 例の scenarios/（yaml の書き方のテンプレート。§3.3） */
export const SCAFFOLD = path.join(PACKAGE_ROOT, "examples/template/scenarios");

export function configText(lang: Lang): string {
  const out = DEFAULT_OUT[lang];
  const java = lang === "java";
  return `# sujigaki.config.yaml（Sujigaki の設定）。パスはこのファイルのあるディレクトリから
input: scenarios/

gen:
  existing: skip                # テスト雛形が既にあるとき: skip（残す）| force（作り直す）
  code:
    lang: ${lang}${java ? "\n    package: com.example.app      # Scenes 型は <package>.scenes、テストは <package>" : ""}
    entities:
      from: ${java ? "com.example.app.domain   # Entity の型の import 元（アプリ側のパッケージ）" : "./src/domain        # Entity の型の import 元（\"./\" で始まればこのディレクトリからのパス）"}
    out:
      generated: ${out.generated}${java ? "" : "         "}   # Scenes 型（毎回上書き・コミットしない）
  test:
    framework: ${DEFAULT_FRAMEWORK[lang]}
    out: ${out.test}${java ? "" : "                 "}         # テスト雛形（初回だけ作る・コミットする）
  diagram:
    format: mermaid             # mermaid | plantuml（md に埋め込む図）
    out: build/sujigaki/diagrams    # コミットしない
`;
}

/** .vscode/settings.json の yaml.schemas（拡張機能 redhat.vscode-yaml） */
export function schemaSettings(root: string): Record<string, string[]> {
  const dir = path.join(PACKAGE_ROOT, "schema/0.1");
  const rel = path.relative(root, dir).split(path.sep).join("/");
  const base = rel.startsWith("..") || path.isAbsolute(rel) ? dir.split(path.sep).join("/") : `./${rel}`;
  return {
    [`${base}/usecase.schema.json`]: ["**/scenarios/usecases/*.yaml"],
    [`${base}/elements.schema.json`]: ["**/scenarios/elements/*.yaml"],
    [`${base}/root.schema.json`]: ["**/scenarios/sujigaki.yaml"],
    [`${base}/config.schema.json`]: [`**/${CONFIG_FILE}`],
  };
}

const GITIGNORE: Record<Lang, string[]> = {
  typescript: [`/${DEFAULT_OUT.typescript.generated}/`, "/build/sujigaki/"],
  java: ["/build/"],
};

export function runInit(root: string, lang: Lang, io: Io): number {
  const made: string[] = [], skipped: string[] = [];
  const put = (file: string, content: string | Buffer) => {
    if (fs.existsSync(file)) { skipped.push(file); return; }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    made.push(file);
  };

  // 1. scenarios/（ルートファイル・要素カタログ・UC のテンプレート）
  const copy = (from: string, to: string) => {
    for (const e of fs.readdirSync(from, { withFileTypes: true })) {
      if (e.isDirectory()) copy(path.join(from, e.name), path.join(to, e.name));
      else put(path.join(to, e.name), fs.readFileSync(path.join(from, e.name)));
    }
  };
  copy(SCAFFOLD, path.join(root, "scenarios"));

  // 2. sujigaki.config.yaml
  put(path.join(root, CONFIG_FILE), configText(lang));

  // 3. .vscode/settings.json（あれば触らない。コメントを壊さないため、足す設定を表示する）
  const settings = path.join(root, ".vscode/settings.json");
  const schemas = schemaSettings(root);
  let settingsHint = false;
  if (fs.existsSync(settings)) {
    if (!fs.readFileSync(settings, "utf8").includes("yaml.schemas")) settingsHint = true;
    skipped.push(settings);
  } else put(settings, JSON.stringify({ "yaml.schemas": schemas }, null, 2) + "\n");

  // 4. .gitignore（生成物はコミットしない。足りない行だけ追記する）
  const gi = path.join(root, ".gitignore");
  const cur = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : "";
  const lines = cur.split(/\r?\n/).map((l) => l.trim());
  const add = GITIGNORE[lang].filter((l) => !lines.includes(l) && !lines.includes(l.replace(/^\//, "")));
  if (add.length) {
    fs.writeFileSync(gi, cur + (cur && !cur.endsWith("\n") ? "\n" : "") + `# Sujigaki の生成物（コミットしない）\n${add.join("\n")}\n`);
    made.push(`${gi}（${add.join(", ")} を追加）`);
  }

  for (const f of made) io.out(`create ${io.rel(f)}`);
  for (const f of skipped) io.out(`skipped (exists) ${io.rel(f)}`);
  if (settingsHint) io.out(`\n.vscode/settings.json に次を足すと、yaml の補完とチェックが効く（拡張機能 redhat.vscode-yaml）:\n${JSON.stringify({ "yaml.schemas": schemas }, null, 2)}`);
  io.out(`
次にすること:
  1. scenarios/usecases/ の yaml を書く（*-template.yaml は書き方の例。消してよい）
  2. suji gen          … 入力チェック → 図 → Scenes 型 → テスト雛形をまとめて作る
                          （図は build/sujigaki/diagrams/*.md。1 つだけなら suji validate / diagram / gen code / gen test）`);
  return 0;
}
