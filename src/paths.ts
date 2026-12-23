// パッケージのルート（dist/ の 1 つ上）。同梱のテンプレート（src/generators/…/templates）を探すのに使う
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BUILTIN_TEMPLATES = path.join(PACKAGE_ROOT, "src/generators");
