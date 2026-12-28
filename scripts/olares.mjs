#!/usr/bin/env node
import { loadEnvFile } from "node:process";

// The chart overrides CMD for terminal sessions. Load only the mounted file,
// never a .env from the directory where the user happens to run the CLI.
try {
  loadEnvFile("/app/data/.env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

if (!process.env.TRADINGAGENTS_BASE_URL && process.env.OLLAMA_BASE_URL) {
  const base = process.env.OLLAMA_BASE_URL.replace(/\/+$/, "");
  process.env.TRADINGAGENTS_BASE_URL = base.endsWith("/v1") ? base : `${base}/v1`;
}

await import("./dist/cli/main.js");
