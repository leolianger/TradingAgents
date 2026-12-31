# TradingAgents on Olares

Build from the checked-out source with Node.js 22 and the npm lockfile.

```sh
version=$(node -p "require('./package.json').version")-olares.1
docker build -t "goai007/tradingagents:$version" .
docker run --rm "goai007/tradingagents:$version" tradingagents --version
docker run --rm -it -v tradingagents_data:/app/data "goai007/tradingagents:$version"
```

A push to main builds linux/amd64 and linux/arm64 and publishes the image tag and `latest`.
The workflow appends `-olares.N` for a nonzero `IMAGE_REVISION` and leaves the CLI version unchanged.
Update both image references in the Olares chart separately.

Run `tradingagents` in the web terminal. The launcher reads `/app/data/.env` on each invocation.
Existing environment variables take precedence. The image stores settings, credentials, sessions
and memory in `/app/data/tradingagents`. Keep this volume private.

For self-hosted models set `TRADINGAGENTS_BASE_URL` and `TRADINGAGENTS_MODEL`.
For Ollama, set `OLLAMA_BASE_URL` and `TRADINGAGENTS_MODEL` (for example, `qwen3:8b`).
An explicit `TRADINGAGENTS_BASE_URL` takes priority. Otherwise, a provider-qualified model such
as `deepseek/deepseek-flash` ignores the Ollama fallback. Empty API keys in older `.env` files are ignored.
See [model configuration](docs/models.md) for provider keys and Tauric data access.

The chart runs the static info page separately with Python on port 8080.
