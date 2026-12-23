// yaml → IR（設計書 §3）。
// 入力の誤り（必須項目の抜けなど）では止めず、そのまま IR にする（Validator が見つける）。
// 止めるのはコマンドの誤りだけ: ファイルが見つからない・yaml として読めない（InputError を投げる。§4）。
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import type { Element, ElementKind, Flow, Project, Step, UseCase } from "../ir/types.js";

/** コマンドの誤り（終了コード 2 で止め、何も書き出さない。§4） */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

const ROOT_FILE = "sujigaki.yaml";
const KINDS: [string, ElementKind][] = [["actors", "actor"], ["boundaries", "boundary"], ["controls", "control"], ["entities", "entity"]];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (v === undefined || v === null ? undefined : String(v));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** yaml ファイルを読む。空のファイルは {} */
export function readYaml(file: string): unknown {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new InputError(`${file}: ファイルが見つからない`);
  }
  try {
    return YAML.parse(text) ?? {};
  } catch (e) {
    const err = e as { linePos?: { line: number; col: number }[]; message: string };
    const pos = err.linePos?.[0];
    throw new InputError(`${file}${pos ? `:${pos.line}:${pos.col}` : ""}: yaml として読めない（${err.message.split("\n")[0]!.replace(/:$/, "")}）`);
  }
}

/**
 * 入力を読む（§6: ディレクトリ・ルートファイル・単一ファイルのどれでもよい）。
 * - ディレクトリ: その中の sujigaki.yaml をルートとして読む
 * - ルートファイル: elements / usecases の `$ref`（glob 可）をたどる
 * - 単一ファイル（§3.1 の形式）: elements と usecases を 1 ファイルに書いたもの
 */
export function loadInput(input: string): Project {
  let file = input;
  if (fs.existsSync(input) && fs.statSync(input).isDirectory()) {
    file = path.join(input, ROOT_FILE);
    if (!fs.existsSync(file)) throw new InputError(`${input}: ${ROOT_FILE} が見つからない`);
  }
  const root = readYaml(file);
  if (!isObj(root)) throw new InputError(`${file}: ルートファイルの形ではない（sujigaki / elements / usecases を書く）`);
  const dir = path.dirname(file);

  const catalog: Element[] = [];
  // elements: カタログを直接書くか、$ref の並び（どちらも可）
  const elementItems = Array.isArray(root.elements) ? root.elements : root.elements === undefined || root.elements === null ? [] : [root.elements];
  for (const item of elementItems) {
    if (isObj(item) && typeof item.$ref === "string") {
      for (const f of resolveRef(dir, item.$ref, file)) catalog.push(...elementsOf(readYaml(f), "catalog", f));
    } else catalog.push(...elementsOf(item, "catalog", file));
  }

  const usecases: UseCase[] = [];
  for (const item of list(root.usecases)) {
    if (isObj(item) && typeof item.$ref === "string") {
      for (const f of resolveRef(dir, item.$ref, file)) usecases.push(useCaseOf(readYaml(f), f));
    } else usecases.push(useCaseOf(item, file));
  }
  return { catalog, usecases };
}

/** カタログのファイルとユースケースのファイルを直接読む（テスト・ツール用） */
export function loadFiles({ elements = [], usecases = [] }: { elements?: string[]; usecases?: string[] }): Project {
  return {
    catalog: elements.flatMap((f) => elementsOf(readYaml(f), "catalog", f)),
    usecases: usecases.map((f) => useCaseOf(readYaml(f), f)),
  };
}

// $ref のパス（ルートファイルからの相対）。ファイル名の部分にだけ * と ? を使える（./usecases/*.yaml）
function resolveRef(dir: string, ref: string, from: string): string[] {
  const full = path.join(dir, ref);   // 入力のパスの形（相対・絶対）のまま
  const base = path.basename(full);
  if (!/[*?]/.test(base)) {
    if (!fs.existsSync(full)) throw new InputError(`${from}: $ref ${ref} が見つからない`);
    return [full];
  }
  const parent = path.dirname(full);
  if (/[*?]/.test(parent)) throw new InputError(`${from}: $ref ${ref}: glob（* ?）はファイル名の部分にだけ使える`);
  if (!fs.existsSync(parent)) throw new InputError(`${from}: $ref ${ref} のフォルダが見つからない`);
  const re = new RegExp("^" + base.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
  return fs.readdirSync(parent).filter((f) => re.test(f)).sort().map((f) => path.join(parent, f));
}

function elementsOf(raw: unknown, scope: string, file: string): Element[] {
  if (!isObj(raw)) return [];
  const out: Element[] = [];
  for (const [key, kind] of KINDS) {
    const items = raw[key];
    if (!isObj(items)) continue;
    for (const [id, v] of Object.entries(items)) {
      const o = isObj(v) ? v : {};
      out.push({ id, kind, label: str(o.label) ?? id, type: str(o.type), from: str(o.from), scope, file });
    }
  }
  return out;
}

function stepOf(raw: unknown): Step {
  const o = isObj(raw) ? raw : {};
  return {
    id: str(o.id) ?? "",
    text: str(o.text),
    control: o.control === true,
    path: Array.isArray(o.path) ? o.path.filter((x) => x !== null && x !== undefined).map(String) : null,
  };
}

function flowOf(raw: unknown, kind: "alt" | "goal"): Flow {
  const o = isObj(raw) ? raw : {};
  return {
    id: str(o.id) ?? "",
    kind,
    // condition: だけ書いて中身なし（null）は空の condition として扱う
    condition: o.condition === null ? "" : str(o.condition),
    steps: list(o.steps).map(stepOf),
    rejoin: kind === "alt" ? str(o.rejoin) : undefined,
    rejoinWritten: kind === "goal" && o.rejoin !== undefined,
  };
}

function useCaseOf(raw: unknown, file: string): UseCase {
  const o = isObj(raw) ? raw : {};
  const id = str(o.id);
  const strings = (v: unknown) => list(v).filter((x) => x !== null && x !== undefined).map(String);
  return {
    id,
    name: str(o.name),
    controller: str(o.controller),
    actor: str(o.actor),
    preconditions: strings(o.preconditions),
    postconditions: strings(o.postconditions),
    elements: elementsOf(o.elements, id ?? file, file),
    flows: [
      { id: "basics", kind: "basic", steps: list(o.basics).map(stepOf), rejoinWritten: false },
      ...list(o.alternates).map((a) => flowOf(a, "alt")),
      ...list(o.goals).map((g) => flowOf(g, "goal")),
    ],
    file,
    raw: o,
  };
}
