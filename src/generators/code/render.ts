// 生成用のデータ → テンプレート（Eta）→ Scenes 型・テスト雛形（設計書 §5.5）
import fs from "node:fs";
import path from "node:path";
import { Eta } from "eta";
import { BUILTIN_TEMPLATES } from "../../paths.js";
import type { Context, Lang } from "./context.js";

export const TEMPLATE_FILES: Record<Lang, { scenes: string; test: string }> = {
  typescript: { scenes: "code/templates/typescript/scenes.ts.eta", test: "test/templates/vitest/scenes-test.ts.eta" },
  java: { scenes: "code/templates/java/scenes.java.eta", test: "test/templates/junit5/scenes-test.java.eta" },
};

export interface RenderOptions {
  lang?: Lang;
  /** Java: パッケージ */
  pkg?: string;
  /** プロジェクトのテンプレート（.sujigaki/templates/）。置いたファイルだけが同梱版より優先される */
  projectTemplates?: string;
}

// 解決順: プロジェクトのテンプレート（templates/ を除いたパス: code/typescript/scenes.ts.eta）→ 同梱
function resolveTemplate(rel: string, projectTemplates?: string): string {
  if (projectTemplates) {
    const p = path.join(projectTemplates, rel.replace("/templates/", "/"));
    if (fs.existsSync(p)) return p;
  }
  return path.join(BUILTIN_TEMPLATES, rel);
}

/** プロジェクトのテンプレートで差し替えているもの（scenes は毎回上書き層なので、差し替えは自己責任。§5.5） */
export function overriddenTemplates(lang: Lang, projectTemplates: string): { kind: "scenes" | "test"; file: string }[] {
  return (["scenes", "test"] as const)
    .map((kind) => ({ kind, file: path.join(projectTemplates, TEMPLATE_FILES[lang][kind].replace("/templates/", "/")) }))
    .filter((x) => fs.existsSync(x.file));
}

/** 識別子に使えない文字を _ に置き換える（テンプレートの ident()） */
const ident = (t: unknown) => String(t).replace(/[^\p{L}\p{N}_$]/gu, "_");

/** Scenes 型とテスト雛形の文字列を作る */
export function render(ctx: Context, { lang = "typescript", pkg = "com.example.app", projectTemplates }: RenderOptions = {}): { scenes: string; test: string } {
  const eta = new Eta({ autoEscape: false, autoTrim: false, useWith: false });
  const one = (rel: string) =>
    eta.renderString(fs.readFileSync(resolveTemplate(rel, projectTemplates), "utf8"), { ...ctx, options: { package: pkg }, ident })
      .replace(/\n{3,}/g, "\n\n");
  const files = TEMPLATE_FILES[lang];
  return { scenes: one(files.scenes), test: one(files.test) };
}
