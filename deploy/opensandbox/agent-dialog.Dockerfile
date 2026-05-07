FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY apps/agent-dialog/package.json ./package.json
COPY apps/agent-dialog/pnpm-lock.yaml ./pnpm-lock.yaml
COPY apps/agent-dialog/tsconfig.json ./tsconfig.json

RUN corepack enable \
  && corepack prepare pnpm@10.33.0 --activate \
  && pnpm install --frozen-lockfile

COPY apps/agent-dialog/src ./src

RUN pnpm build \
  && pnpm prune --prod

FROM node:22-bookworm-slim

WORKDIR /app

ENV AGENT_DIALOG_HOST=0.0.0.0
ENV AGENT_DIALOG_PORT=8787

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

EXPOSE 8787

CMD ["node", "dist/src/index.js"]
