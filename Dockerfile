FROM node:22-bookworm-slim AS builder
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:22-bookworm-slim
# The existing Olares chart runs /opt/venv/bin/python -u serve.py for its info page.
RUN apt-get update && apt-get install -y --no-install-recommends python3 ca-certificates \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /opt/venv/bin && ln -s /usr/bin/python3 /opt/venv/bin/python \
 && usermod -l appuser -d /home/appuser -m node && groupmod -n appuser node \
 && install -d -o appuser -g appuser /home/appuser/app /app/data

ENV NODE_ENV=production TRADINGAGENTS_HOME=/app/data/tradingagents TRADINGAGENTS_NO_UPDATE_CHECK=1
WORKDIR /home/appuser/app
COPY --from=builder /build/node_modules ./node_modules
COPY --from=builder /build/dist ./dist
COPY package.json serve.py ./
COPY web_ui ./web_ui
COPY scripts/olares-env.mjs ./
COPY --chmod=755 scripts/olares.mjs ./olares.mjs
RUN ln -s /home/appuser/app/olares.mjs /usr/local/bin/tradingagents
USER appuser
RUN tradingagents --version
CMD ["tradingagents"]
