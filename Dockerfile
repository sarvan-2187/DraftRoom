# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV SELF_HOST_BUILD=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 DATA_DIR=/app/data
RUN addgroup -S -g 1000 app && adduser -S -u 1000 -G app -h /home/app app && mkdir -p /app/data && chown app:app /app/data

# AI CLIs, so drafting can use your Claude or ChatGPT login instead of an API key.
# Build with --build-arg AI_CLIS="" for a smaller image that only uses ANTHROPIC_API_KEY.
# "copilot" and "opencode" can be added to the list; they are untested on this Alpine image.
ARG AI_CLIS="claude codex"
ARG CLAUDE_CODE_VERSION=2.1.346
ARG CODEX_VERSION=0.177.3
ARG COPILOT_VERSION=1.0.125
ARG OPENCODE_VERSION=1.19.6
RUN set -e; pkgs=""; \
    case " $AI_CLIS " in *" claude "*) apk add --no-cache libgcc libstdc++ ripgrep; pkgs="$pkgs @anthropic-ai/claude-code@$CLAUDE_CODE_VERSION";; esac; \
    case " $AI_CLIS " in *" codex "*) pkgs="$pkgs @openai/codex@$CODEX_VERSION";; esac; \
    case " $AI_CLIS " in *" copilot "*) pkgs="$pkgs @github/copilot@$COPILOT_VERSION";; esac; \
    case " $AI_CLIS " in *" opencode "*) pkgs="$pkgs opencode-ai@$OPENCODE_VERSION";; esac; \
    if [ -n "$pkgs" ]; then npm install -g --no-audit --no-fund $pkgs && npm cache clean --force; fi; \
    mkdir -p /home/app/.claude /home/app/.codex /home/app/.copilot /home/app/.local/share/opencode && chown -R app:app /home/app
# Logins live in these folders; docker-compose keeps them in volumes.
ENV HOME=/home/app CLAUDE_CONFIG_DIR=/home/app/.claude CODEX_HOME=/home/app/.codex USE_BUILTIN_RIPGREP=0
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
VOLUME /app/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
CMD ["node", "server.js"]
