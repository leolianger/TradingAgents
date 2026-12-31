#!/usr/bin/env node
import { loadEnvFile } from "node:process";
import { HOSTED_PROVIDERS } from "./dist/contracts/model.js";

// The chart overrides CMD for terminal sessions. Load only the mounted file,
// never a .env from the directory where the user happens to run the CLI.
try {
  loadEnvFile("/app/data/.env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

// .env files seeded by older chart versions contain empty provider keys.
for (const [name, value] of Object.entries(process.env)) {
  if (name.endsWith("_API_KEY") && !value.trim()) delete process.env[name];
}

// The CLI treats a base URL as an explicit OpenAI-compatible server. A legacy
// Ollama URL must not override a hosted provider or a ChatGPT subscription.
const model = process.env.TRADINGAGENTS_MODEL?.trim() ?? "";
const provider = model.includes("/") ? model.split("/", 1)[0] : "";
const hosted = provider === "chatgpt" || HOSTED_PROVIDERS.includes(provider);
const ollama = process.env.OLLAMA_BASE_URL?.trim();
if (!hosted && !process.env.TRADINGAGENTS_BASE_URL?.trim() && ollama) {
  const base = ollama.replace(/\/+$/, "");
  process.env.TRADINGAGENTS_BASE_URL = base.endsWith("/v1") ? base : `${base}/v1`;
}

await import("./dist/cli/main.js");
