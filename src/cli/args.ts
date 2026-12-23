// コマンドライン引数の読み取り。知らないオプション・値のないオプションはコマンドの誤り（InputError → 終了コード 2）
import { InputError } from "../parser/index.js";

export interface OptionSpec {
  /** 値を取るオプション（--name / -n） */
  values?: Record<string, string[]>;
  /** フラグ */
  flags?: Record<string, string[]>;
}

export interface Parsed {
  positionals: string[];
  values: Record<string, string>;
  flags: Set<string>;
}

/** spec の key が正式名、配列が書き方（["--out", "-o"]） */
export function parseArgs(argv: string[], spec: OptionSpec, usage: string): Parsed {
  const out: Parsed = { positionals: [], values: {}, flags: new Set() };
  const find = (table: Record<string, string[]> | undefined, a: string) =>
    Object.entries(table ?? {}).find(([, names]) => names.includes(a))?.[0];
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i]!;
    let inline: string | undefined;
    if (a.startsWith("--") && a.includes("=")) { inline = a.slice(a.indexOf("=") + 1); a = a.slice(0, a.indexOf("=")); }
    if (a === "--") { out.positionals.push(...argv.slice(i + 1)); break; }
    if (!a.startsWith("-") || a === "-") { out.positionals.push(a); continue; }
    const v = find(spec.values, a);
    if (v) {
      const value = inline ?? argv[++i];
      if (value === undefined || (inline === undefined && value.startsWith("-"))) throw new InputError(`${a} に値がない\n${usage}`);
      out.values[v] = value;
      continue;
    }
    const f = find(spec.flags, a);
    if (f && inline === undefined) { out.flags.add(f); continue; }
    throw new InputError(`知らないオプション: ${argv[i]}\n${usage}`);
  }
  return out;
}
