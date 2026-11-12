#!/usr/bin/env node
/**
 * `dil-keeper` — the executable entry (package.json `bin`) for those who hold a
 * key. It wires process streams into `run` (keeper-run.ts) and exits with the
 * code it returns; tests exercise `run` directly.
 */

import process from "node:process";
import { run } from "./keeper-run.js";

process.exit(run(process.argv.slice(2), process.stdout, process.stderr));
