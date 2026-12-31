// Run with npm run build && node --test scripts/olares.test.mjs
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { switchingActions } from "../dist/cli/setup/switching.js";
import { resolveStartup } from "../dist/cli/startup.js";
import {
  KEY_VARS,
  loadSettings,
  resolvePaths,
  saveCredential,
  saveModel,
  saveServer,
} from "../dist/config/index.js";
import { resolveContextWindow } from "../dist/engine/factory.js";
import { prepareOlaresEnv } from "./olares-env.mjs";

const muse = { model: "muse-glimmer-1.5-30b-iq3-s", baseURL: "https://muse.example/v1" };
const legacy = {
  OLLAMA_BASE_URL: "http://127.0.0.1:11434",
  TRADINGAGENTS_MODEL: "qwen3:8b",
  TRADINGAGENTS_BASE_URL: "https://legacy.example/v1",
  TRADINGAGENTS_MODEL_API_KEY: "old-key-must-stay-off-other-servers",
};

async function fixture(t, overrides = {}) {
  const home = await mkdtemp(join(tmpdir(), "olares-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const env = { TRADINGAGENTS_HOME: home, ...legacy, ...overrides };
  prepareOlaresEnv(env, KEY_VARS);
  const paths = resolvePaths(env);
  const start = () =>
    resolveStartup(
      {},
      {
        load: (flags) => loadSettings(env, { flags }),
        signedIn: async () => false,
        savedRoute: async () => undefined,
      },
      { interactive: true },
    );
  return { env, paths, start };
}

test("old model variables and blank provider keys leave first-run setup available", async (t) => {
  const { env, start } = await fixture(t, { OPENAI_API_KEY: "", DEEPSEEK_API_KEY: "  " });
  for (const name of Object.keys(legacy)) assert.equal(env[name], undefined);
  const first = await start();
  assert.equal(first.kind, "setup");
  assert.deepEqual(first.settings.problems, []);
});

test("/model selects Muse immediately and after restart without forwarding the old server key", async (t) => {
  const { env, paths, start } = await fixture(t);
  let active;
  const actions = switchingActions(
    { saveServer: (server) => saveServer(server, undefined, paths) },
    {
      choose: async ({ provider, model }) =>
        (await loadSettings(env, { flags: { model: `${provider}/${model}` } })).model,
      endpointOf: (route) => route.baseURL,
      apply: (route) => {
        active = route;
      },
    },
  );
  await actions.saveServer(muse);
  assert.equal(active.baseURL, muse.baseURL);
  assert.equal(active.apiKey, undefined);
  const restarted = await start();
  assert.equal(restarted.kind, "ready");
  assert.deepEqual(restarted.settings.model, active);
  const result = await resolveContextWindow(active, {
    fetch: async (url) => {
      assert.equal(url, `${muse.baseURL}/models`);
      return Response.json({ data: [{ id: muse.model, max_model_len: 131072 }] });
    },
  });
  assert.equal(result.window, 131072);
});

test("previously saved Ollama server and bound key survive the upgrade", async (t) => {
  const { paths, start } = await fixture(t);
  const saved = { baseURL: "https://ollama.example/v1", model: "qwen3:8b" };
  const key = "test-key-for-local-unit-tests-only";
  await saveServer(saved, key, paths);
  const { settings } = await start();
  assert.equal(settings.model.baseURL, saved.baseURL);
  assert.equal(settings.model.model, saved.model);
  assert.equal(settings.model.apiKey, key);
});

test("a saved DeepSeek model uses its provider key even with stale Ollama settings", async (t) => {
  const key = "test-key-for-deepseek-unit-tests-only";
  const { paths, start } = await fixture(t, { DEEPSEEK_API_KEY: "obsolete-installation-key" });
  await saveCredential("deepseek", key, paths);
  await saveModel({ provider: "deepseek", model: "deepseek-flash" }, paths);
  const { settings } = await start();
  assert.equal(settings.model.provider, "deepseek");
  assert.equal(settings.model.apiKey, key);
});

test("provider variables and aliases cannot bypass setup or override /login", async (t) => {
  const keys = Object.fromEntries(
    Object.values(KEY_VARS)
      .flat()
      .map((name) => [name, "old-installation-key"]),
  );
  const { env, start } = await fixture(t, keys);
  for (const name of Object.keys(keys)) assert.equal(env[name], undefined);
  assert.equal((await start()).kind, "setup");
});

test("upstream CLI without the Olares launcher still honors its original environment", async (t) => {
  const { env } = await fixture(t);
  const { model } = await loadSettings({ ...env, ...legacy });
  assert.equal(model.baseURL, legacy.TRADINGAGENTS_BASE_URL);
  assert.equal(model.model, legacy.TRADINGAGENTS_MODEL);
});

test("adding a Tauric key keeps the selected Muse server across restarts", async (t) => {
  const { paths, start } = await fixture(t, { TAURIC_API_KEY: "obsolete-installation-key" });
  await saveServer(muse, undefined, paths);
  const fresh = "stored-through-login-test-key";
  await saveCredential("tauric", fresh, paths);
  const { settings } = await start();
  assert.equal(settings.model.baseURL, muse.baseURL);
  assert.equal(settings.model.apiKey, undefined);
  assert.equal(settings.tauricKey, fresh);
  assert.equal(settings.keyFrom.tauric, "stored");
});

const router = {
  provider: "openai-compatible",
  baseURL: "https://router.example.olares.cn/v1",
  model: "default-chat",
};

function models(...data) {
  return { fetch: async () => Response.json({ data }) };
}

test("compatible endpoints use the selected model's serving window", async () => {
  const route = { ...router, ...muse };
  for (const [metadata, expected] of [
    [{ max_model_len: 8192, context_length: 65536 }, 8192],
    [{ context_length: 262144 }, 262144],
    [{ meta: { n_ctx: 73728 } }, 73728],
    [{ max_model_len: -1, context_length: "unknown", meta: { n_ctx: 16384 } }, 16384],
    [{ context_size: 131072 }, 131072],
  ]) {
    const result = await resolveContextWindow(
      route,
      models({ id: "other", max_model_len: 4096 }, { id: route.model, ...metadata }),
    );
    assert.deepEqual(result, { window: expected });
  }
});

test("Router estimates the missing window without borrowing another model's limit", async () => {
  const local = "Olares/jesdga/Muse-Glimmer-1.5-Basalt:NVFP4";
  for (const route of [
    router,
    { ...router, baseURL: "https://router.example.olares.com/v1/", model: local },
  ]) {
    const result = await resolveContextWindow(
      route,
      models({ id: "other", context_size: 256000 }, { id: local }),
    );
    assert.equal(result.window, 131072);
    assert.match(result.notice, /131,072/);
    const reported = await resolveContextWindow(route, models({ id: route.model, context_length: 16384 }));
    assert.deepEqual(reported, { window: 16384 });
  }
});

test("other servers, invalid metadata and unrelated routes keep the standard fallback", async () => {
  for (const route of [
    { ...router, baseURL: "https://router.example.olares.cn.example.com/v1" },
    { ...router, baseURL: "http://localhost:11434/v1" },
    { ...router, model: "cloud/test" },
    { ...router, ...muse },
  ]) {
    const result = await resolveContextWindow(
      route,
      models({ id: route.model, context_length: -1, meta: { n_ctx: 1.5 }, context_size: "32768" }),
    );
    assert.equal(result.window, 32768);
  }
});

test("existing window overrides survive and skip the server probe", async () => {
  let calls = 0;
  const result = await resolveContextWindow(
    { ...router, contextWindow: 49152 },
    {
      fetch: async () => {
        calls++;
        return Response.json({ data: [] });
      },
    },
  );
  assert.equal(calls, 0);
  assert.deepEqual(result, { window: 49152 });
});

test("Router model selection survives a restart without persisting the estimate", async (t) => {
  const { paths, start } = await fixture(t);
  await saveServer({ baseURL: router.baseURL, model: router.model }, undefined, paths);
  const first = (await start()).settings.model;
  assert.equal((await resolveContextWindow(first, models())).window, 131072);
  const next = (await start()).settings.model;
  assert.equal(next.contextWindow, undefined);
  assert.equal(
    (await resolveContextWindow(next, models({ id: router.model, context_size: 8192 }))).window,
    8192,
  );
});
