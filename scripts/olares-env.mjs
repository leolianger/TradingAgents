// Ignore stale installation settings without changing the user's files.
// Keep runtime settings such as TRADINGAGENTS_HOME and terminal options.
export function prepareOlaresEnv(env, keyVars) {
  delete env.OLLAMA_BASE_URL;
  delete env.TRADINGAGENTS_MODEL;
  delete env.TRADINGAGENTS_BASE_URL;
  delete env.TRADINGAGENTS_MODEL_API_KEY;
  for (const names of Object.values(keyVars)) {
    for (const name of names) delete env[name];
  }
}
