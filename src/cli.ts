#!/usr/bin/env node
// suji コマンドの入口（package.json の bin）。中身は cli/main.ts
import { run } from "./cli/main.js";

process.exitCode = await run(process.argv.slice(2));
