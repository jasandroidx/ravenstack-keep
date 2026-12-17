#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const tsxPkg = path.dirname(require.resolve("tsx/package.json"));
const cli = path.join(tsxPkg, "dist/cli.mjs");
const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "keep-forge.ts");
const result = spawnSync(process.execPath, [cli, script, ...process.argv.slice(2)], { stdio: "inherit" });
process.exit(result.status ?? 1);
