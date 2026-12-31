# TradingAgents on Olares

Build from the checked-out source with Node.js 22 and the npm lockfile.

```sh
version=$(node -p "require('./package.json').version")-olares.3
docker build -t "goai007/tradingagents:$version" .
docker run --rm "goai007/tradingagents:$version" tradingagents --version
docker run --rm -it -v tradingagents_data:/app/data "goai007/tradingagents:$version"
```

A push to main builds linux/amd64 and linux/arm64 and publishes the image tag and `latest`.
The workflow appends `-olares.N` for a nonzero `IMAGE_REVISION` and leaves the CLI version unchanged.
Update both image references in the Olares chart separately.

### First launch

Installation requires no API keys or model settings. Open the web terminal and follow the
setup prompts. Use `/model` to choose a model for this and future sessions and `/login`
to connect a provider or update a key. For Tauric financial data, select Tauric in `/login`.
Settings, credentials and sessions live in `/app/data/tradingagents`. Keep the volume private.

For Ollama or Muse, use `/model`, choose **OpenAI-compatible server**, enter the
server URL including `/v1`, the exact model ID and a key if the server requires one. Use an
address reachable from the app container. For example, an Ollama URL might be
`http://ollama.example:11434/v1` with model `qwen3:8b`.

### Context window

Use `/status` to check the active window. A saved `contextWindow` takes priority. Otherwise,
TradingAgents checks the selected model in `/v1/models` for `max_model_len`, `context_length`,
`meta.n_ctx` or `context_size`.

If the window is unknown, the Olares Router endpoints `router.<user>.olares.cn/v1` and
`router.<user>.olares.com/v1` assume 131,072 tokens for `default-chat` and `Olares/` model IDs.
This estimate is shown at startup and is never saved. It does not increase server capacity.
If the backend supports fewer tokens, set the lower limit in the [model configuration](docs/models.md).
Other OpenAI-compatible endpoints keep the 32,768-token fallback.

### Upgrading from an older chart

Before upgrading, keep a secure copy of any keys, server addresses and model IDs configured
only in the Olares installation form or a legacy `.env` file. The new chart has no installation
fields. The Olares launcher neither creates nor reads `.env` and ignores model and provider
credentials inherited from the environment, including keys set with `export` in the terminal.
Existing files, reports and in-app settings remain in place. No legacy secrets are copied automatically.

If needed, enter the settings again during first-run setup or use `/model` for the model and
custom server details and `/login` for provider keys. For Tauric data with Muse, keep Muse
selected and add Tauric via `/login`. Use `/status` to check the active model.

The old file may contain plaintext keys. Once you verify the new configuration, you can delete
`Data/tradingagents/.env` in Olares Files. The app never deletes it automatically.

Before upgrading, back up any shared skills added to the old container's `~/.agents/skills`.
Restore them there after upgrading. The Olares chart now mounts that directory from
`/app/data/tradingagents/shared-skills`. The separate app-specific skills directory
`/app/data/tradingagents/skills` retains its higher priority.

If the terminal displays `Process exited` after the upgrade, click **Restart bash**.
The upstream CLI outside the Olares launcher retains its normal environment-variable behavior.

Run the offline checks with `npm run build && node --test scripts/olares.test.mjs`.

See [model configuration](docs/models.md) for provider keys and Tauric data access.

The chart runs the static info page separately with Python on port 8080.
