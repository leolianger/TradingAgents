#!/usr/bin/env node
import { KEY_VARS } from "./dist/config/env.js";
import { prepareOlaresEnv } from "./olares-env.mjs";

// Olares uses the CLI's own settings and credential store. Do not load .env.
prepareOlaresEnv(process.env, KEY_VARS);
await import("./dist/cli/main.js");
