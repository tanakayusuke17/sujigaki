// sujigaki 本体の入口（CLI は M3。設計書 §2 の Parser → IR → Validator → Generator）
export type * from "./ir/types.js";
export { modelOf, scenesName, type UseCaseModel } from "./ir/model.js";
export { normalize, stepKey, groupKeys } from "./ir/keys.js";
export { loadInput, loadFiles, readYaml, InputError } from "./parser/index.js";
export { validate, validateUseCase, formatDiagnostic, type Diagnostic, type Severity } from "./validator/index.js";
export { buildDiagram, mermaidCore, mermaid, plantuml, renderDiagramMarkdown, type Diagram, type DiagramFormat, type DiagramOptions } from "./generators/diagram/index.js";
export { buildContext, CONTEXT_VERSION, type Context, type ContextOptions, type Lang } from "./generators/code/context.js";
export { render, TEMPLATE_FILES, type RenderOptions } from "./generators/code/render.js";
export { loadConfig, readConfig, CONFIG_FILE, DEFAULT_OUT, type Config, type RawConfig } from "./config.js";
export { main as cliMain, run as cliRun } from "./cli/main.js";
