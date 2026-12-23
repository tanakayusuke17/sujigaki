// 設定ファイル（sujigaki.config.yaml）の読み込み・チェック・既定値（設計書 §6.2）。
// チェックは schema/0.1/config.schema.json をそのまま使う（設定の項目の正は Schema）。誤りはコマンドの誤り（InputError）。
import fs from "node:fs";
import path from "node:path";
import { InputError, readYaml } from "./parser/index.js";
import { PACKAGE_ROOT } from "./paths.js";
import type { Lang } from "./generators/code/context.js";
import type { DiagramFormat } from "./generators/diagram/index.js";

export const CONFIG_FILE = "sujigaki.config.yaml";
export const CONFIG_SCHEMA = path.join(PACKAGE_ROOT, "schema/0.1/config.schema.json");

/** 書いたままの設定（Schema の形） */
export interface RawConfig {
  input?: string;
  gen?: {
    existing?: "skip" | "force";
    code?: { lang?: Lang; package?: string; stubs?: boolean; out?: { generated?: string; stubs?: string }; entities?: { from?: string } };
    test?: { framework?: "vitest" | "junit5"; out?: string };
    diagram?: { format?: DiagramFormat; out?: string };
    docs?: { out?: string };
  };
  templates?: { extends?: string };
  rules?: Record<string, "on" | "off" | boolean>;
}

/** 既定値を埋め、パスをプロジェクトのルートからの絶対パスにした設定 */
export interface Config {
  /** 設定ファイル（なければ null） */
  file: string | null;
  /** プロジェクトのルート（設定ファイルのあるディレクトリ。なければカレントディレクトリ） */
  root: string;
  input: string;
  existing: "skip" | "force";
  lang: Lang;
  pkg: string;
  stubs: boolean;
  entitiesFrom?: string;
  out: { generated: string; stubs: string; test: string; diagram: string; docs: string };
  framework: "vitest" | "junit5";
  diagramFormat: DiagramFormat;
  templatesExtends?: string;
  /** .sujigaki/templates/（プロジェクトのテンプレート） */
  projectTemplates: string;
  /** 表示しない規則（rules: { R8: off }） */
  rulesOff: Set<string>;
}

/** 表示を切り替えられる規則（info）。error は切り替えられない（§4） */
export const INFO_RULES = ["R8", "R9"];

/** 言語ごとの既定の出力先（§6.2 の表） */
export const DEFAULT_OUT: Record<Lang, { generated: string; stubs: string; test: string }> = {
  typescript: { generated: "src/generated", stubs: "src/", test: "tests/" },
  java: { generated: "build/generated-sources/sujigaki", stubs: "src/main/java", test: "src/test/java" },
};
export const DEFAULT_FRAMEWORK: Record<Lang, "vitest" | "junit5"> = { typescript: "vitest", java: "junit5" };

// ---- Schema の小さなチェッカー（config.schema.json で使っている範囲: type / properties / additionalProperties / enum / propertyNames.pattern）----
type Schema = {
  type?: string | string[]; properties?: Record<string, Schema>; additionalProperties?: boolean | Schema;
  enum?: unknown[]; propertyNames?: { pattern?: string };
};
const typeOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);
const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

function check(v: unknown, s: Schema, where: string, errors: string[]): void {
  if (s.enum && !s.enum.includes(v)) { errors.push(`${where}: ${show(v)} は使えない（${s.enum.map(show).join(" | ")}）`); return; }
  if (s.type) {
    const types = Array.isArray(s.type) ? s.type : [s.type];
    const t = typeOf(v);
    if (!types.includes(t) && !(t === "integer" && types.includes("number"))) { errors.push(`${where}: ${types.join(" か ")} で書く（${show(v)}）`); return; }
  }
  if (typeOf(v) !== "object") return;
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    const w = where ? `${where}.${k}` : k;
    if (s.propertyNames?.pattern && !new RegExp(s.propertyNames.pattern).test(k)) { errors.push(`${w}: この名前は使えない`); continue; }
    const p = s.properties?.[k];
    if (p) check(x, p, w, errors);
    else if (s.additionalProperties === false) errors.push(`${w}: 知らない項目`);
    else if (typeof s.additionalProperties === "object") check(x, s.additionalProperties, w, errors);
  }
}

/** 設定ファイルを読んで Schema でチェックする（誤りは InputError） */
export function readConfig(file: string): RawConfig {
  const raw = readYaml(file) ?? {};
  const errors: string[] = [];
  check(raw, JSON.parse(fs.readFileSync(CONFIG_SCHEMA, "utf8")) as Schema, "", errors);
  if (errors.length) throw new InputError(`${shown(file)}: 設定の誤り\n${errors.map((e) => `  ${e || "(全体)"}`).join("\n")}`);
  return raw as RawConfig;
}

/** 表示用のパス: カレントディレクトリの中なら相対パス、外なら絶対パス */
export function shown(p: string): string {
  const r = path.relative(process.cwd(), path.resolve(p));
  return !r ? "." : r.startsWith("..") || path.isAbsolute(r) ? path.resolve(p) : r;
}

export interface ConfigOverrides { lang?: Lang; input?: string }

/**
 * 設定を読む。file を指定しなければカレントディレクトリの sujigaki.config.yaml を探し、なければ既定値だけで動く。
 * 設定ファイルの中のパスは、設定ファイルのあるディレクトリ（プロジェクトのルート）から。
 */
export function loadConfig(file?: string, overrides: ConfigOverrides = {}): Config {
  let found: string | null = null;
  if (file) {
    if (!fs.existsSync(file)) throw new InputError(`${file}: ファイルが見つからない`);
    found = path.resolve(file);
  } else if (fs.existsSync(CONFIG_FILE)) found = path.resolve(CONFIG_FILE);
  const raw: RawConfig = found ? readConfig(found) : {};
  const root = found ? path.dirname(found) : process.cwd();
  const at = (p: string) => path.resolve(root, p);
  const gen = raw.gen ?? {};
  const lang: Lang = overrides.lang ?? gen.code?.lang ?? "typescript";
  const def = DEFAULT_OUT[lang];
  // -l で言語を変えたときは、その言語の既定のフレームワークを使う
  const framework = overrides.lang ? DEFAULT_FRAMEWORK[lang] : gen.test?.framework ?? DEFAULT_FRAMEWORK[lang];
  if ((lang === "typescript") !== (framework === "vitest"))
    throw new InputError(`${found ? shown(found) : CONFIG_FILE}: gen.test.framework（${framework}）は gen.code.lang（${lang}）と組み合わせられない（typescript → vitest、java → junit5）`);
  const rulesOff = new Set(Object.entries(raw.rules ?? {}).filter(([, v]) => v === "off" || v === false).map(([k]) => k));
  for (const r of Object.keys(raw.rules ?? {})) if (!INFO_RULES.includes(r))
    throw new InputError(`${shown(found!)}: rules.${r}: 有効/無効を切り替えられるのは info の規則（${INFO_RULES.join(" / ")}）だけ`);
  return {
    file: found,
    root,
    // CLI で指定した入力はカレントディレクトリから、設定の input はプロジェクトのルートから
    // 読み込みの誤りのメッセージに出るので、表示用のパス（カレントディレクトリからの相対）にしておく
    input: shown(overrides.input ?? at(raw.input ?? "scenarios/")),
    existing: gen.existing ?? "skip",
    lang,
    pkg: gen.code?.package ?? "com.example.app",
    stubs: gen.code?.stubs ?? false,
    entitiesFrom: gen.code?.entities?.from,
    out: {
      generated: at(gen.code?.out?.generated ?? def.generated),
      stubs: at(gen.code?.out?.stubs ?? def.stubs),
      test: at(gen.test?.out ?? def.test),
      diagram: at(gen.diagram?.out ?? "build/sujigaki/diagrams"),
      docs: at(gen.docs?.out ?? "build/sujigaki/docs"),
    },
    framework,
    diagramFormat: gen.diagram?.format ?? "mermaid",
    templatesExtends: raw.templates?.extends,
    projectTemplates: at(".sujigaki/templates"),
    rulesOff,
  };
}
