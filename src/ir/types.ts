// IR（中間表現）。設計書 §2: 入力（yaml）と出力（図・Scenes 型・テスト雛形）をつなぐ。
// Parser が yaml をこの形に整え、Validator と各 Generator はこれだけを見る。
// 入力の誤りがあっても作る（生成を止めない。§4）ので、必須項目も undefined になりうる。

export type ElementKind = "actor" | "boundary" | "control" | "entity";

/** 要素（Actor / Boundary / Control / Entity）。カタログか、ユースケースのローカル定義 */
export interface Element {
  id: string;
  kind: ElementKind;
  label: string;
  /** Entity の型名（省略時は ID。§5.2） */
  type?: string;
  /** Entity の型の import 元（§5.2） */
  from?: string;
  /** 定義した場所（catalog = 共有カタログ、それ以外はユースケース ID） */
  scope: "catalog" | string;
  file: string;
}

export interface Step {
  id: string;
  text?: string;
  control: boolean;
  /** 書いた path。省略したら null（図に出ない） */
  path: string[] | null;
}

export type FlowKind = "basic" | "alt" | "goal";

/** フロー。basics が 1 つ（id = "basics"）、alternates / goals の各分岐が 1 つずつ */
export interface Flow {
  id: string;
  kind: FlowKind;
  condition?: string;
  steps: Step[];
  /** 戻り先のステップ ID（alternates のみ。goals に書かれていても使わない） */
  rejoin?: string;
  /** goals に rejoin が書かれていた（R4） */
  rejoinWritten: boolean;
}

export interface UseCase {
  id?: string;
  name?: string;
  controller?: string;
  actor?: string;
  preconditions: string[];
  postconditions: string[];
  /** この UC でしか使わない要素（ローカル定義） */
  elements: Element[];
  /** basics → alternates → goals の順。先頭は必ず basics */
  flows: Flow[];
  file: string;
  /** 書いた yaml（R13 の確認用） */
  raw: Record<string, unknown>;
}

/** 読み込んだ yaml 一式 */
export interface Project {
  /** 共有カタログの要素（書いた順） */
  catalog: Element[];
  usecases: UseCase[];
}
