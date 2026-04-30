FROM node:22-bookworm-slim AS base

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/agent-bridge/package.json apps/agent-bridge/package.json
RUN pnpm install --filter @vibe-work/agent-bridge... --frozen-lockfile

COPY apps/agent-bridge apps/agent-bridge
RUN pnpm --filter @vibe-work/agent-bridge build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV AGENT_BRIDGE_HOST=0.0.0.0
ENV AGENT_BRIDGE_PORT=8787
ENV AGENT_BRIDGE_WORKSPACE_PATH=/workspace
WORKDIR /app

RUN corepack enable \
  && npm install -g @openai/codex \
  && mkdir -p /workspace

COPY --from=base /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/apps/agent-bridge ./apps/agent-bridge

EXPOSE 8787
CMD ["node", "apps/agent-bridge/dist/index.js"]
