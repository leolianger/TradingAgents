# TradingAgents on Olares

Build from the checked-out source with Node.js 22 and the npm lockfile.

```sh
version=$(node -p "require('./package.json').version")
docker build -t "goai007/tradingagents:$version" .
docker run --rm "goai007/tradingagents:$version" tradingagents --version
docker run --rm -it -v tradingagents_data:/app/data "goai007/tradingagents:$version"
```

A push to main builds linux/amd64 and linux/arm64 and publishes the package version and latest.
Update both image references in the Olares chart separately.

Run `tradingagents` in the web terminal. The launcher reads `/app/data/.env` on each invocation.
Existing environment variables take precedence. The image stores settings, credentials, sessions
and memory in `/app/data/tradingagents`. Keep this volume private.

For self-hosted models set `TRADINGAGENTS_BASE_URL` and `TRADINGAGENTS_MODEL`.
The launcher also accepts the chart's `OLLAMA_BASE_URL` as a fallback for the server URL.
See [model configuration](docs/models.md) for provider keys and Tauric data access.

The chart runs the static info page separately with Python on port 8080.
