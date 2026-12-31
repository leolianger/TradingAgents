// Copyright 2026 Tauric Research
// SPDX-License-Identifier: Apache-2.0
/**
 * Models served through an OpenAI-compatible chat completions endpoint: vLLM, Ollama, LM Studio
 * and the hosted services that speak the same API. The endpoint comes from configuration.
 */

import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { endpointOf, type ModelClient } from "../contracts/index.js";
import { REQUEST_MS } from "../contracts/limits.js";
import { AiSdkModelClient } from "./ai-sdk.js";

/** The key a server's raw request options are sent under (the SDK reads it up to its first dot). */
const NAME = "model";

type OpenAICompatibleConfig = {
  baseURL: string;
  model: string;
  apiKey?: string;
  /**
   * How the server switches a model's thinking on and off. "chat-template" sends vLLM's
   * chat_template_kwargs.enable_thinking (Qwen and similar templates).
   */
  thinkingSwitch?: "chat-template" | "none";
  fetch?: typeof globalThis.fetch;
  /** How long a request may send nothing before it is ended as stalled. */
  stallMs?: number;
};

/** Who a server's replay data may be sent back to: its endpoint and model. */
export function compatibleReplayKey(server: { baseURL: string; model: string }): string {
  return `openai-compatible ${endpointOf(server.baseURL)} ${server.model}`;
}

export function openAICompatibleClient(config: OpenAICompatibleConfig): ModelClient {
  const provider = createOpenAICompatible({
    name: NAME,
    baseURL: config.baseURL,
    includeUsage: true,
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    ...(config.fetch ? { fetch: config.fetch } : {}),
  });
  return new AiSdkModelClient(
    provider.chatModel(config.model),
    config.model,
    (request) => {
      const { topK, thinking, ...sampling } = request.sampling ?? {};
      const raw: Record<string, number | { enable_thinking: boolean }> = {};
      if (topK !== undefined) raw.top_k = topK; // the SDK maps no top_k for this provider
      if (thinking !== undefined && config.thinkingSwitch === "chat-template") {
        raw.chat_template_kwargs = { enable_thinking: thinking };
      }
      return Object.keys(raw).length ? { sampling, providerOptions: { [NAME]: raw } } : { sampling };
    },
    config.stallMs,
    { replayKey: compatibleReplayKey(config) },
  );
}

/** Only apply the Router fallback to its chat alias and qualified local model IDs. */
export function isOlaresChatRoute(baseURL: string, model: string): boolean {
  if (model !== "default-chat" && !model.startsWith("Olares/")) return false;
  const url = URL.parse(baseURL);
  return !!url && /^router\.[^.]+\.olares\.(cn|com)$/.test(url.hostname) && /^\/v1\/?$/.test(url.pathname);
}

type ServerModel = {
  id?: unknown;
  max_model_len?: unknown;
  context_length?: unknown;
  meta?: { n_ctx?: unknown };
  context_size?: unknown;
};

/** Read only the selected model's serving limits, never another model's or a training window. */
export async function serverContextWindow(
  config: Pick<OpenAICompatibleConfig, "baseURL" | "model" | "apiKey" | "fetch">,
): Promise<number | undefined> {
  try {
    const response = await (config.fetch ?? fetch)(`${config.baseURL.replace(/\/$/, "")}/models`, {
      headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {},
      signal: AbortSignal.timeout(REQUEST_MS.modelProbe),
    });
    if (!response.ok) return undefined;
    const body = (await response.json()) as { data?: ServerModel[] };
    const entry = body.data?.find((item) => item?.id === config.model);
    if (!entry) return undefined;
    // vLLM, Basalt and Router use different names for the same limit.
    return [entry.max_model_len, entry.context_length, entry.meta?.n_ctx, entry.context_size].find(
      (value): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0,
    );
  } catch {
    return undefined;
  }
}
