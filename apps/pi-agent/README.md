# pi-agent

`apps/pi-agent` 是 `vibe_work` 的独立 AI planning 服务。第一阶段只提供 headless API，让 Java control-plane 通过领域接口获取 planning，避免 Java 直接持有 provider key、prompt 和模型协议。

## API

- `GET /healthz`
- `POST /v1/planning/build`

`/v1/planning/build` 的响应会包含结构化 `codeReferences`（如 `index.html`、`src/main.ts`），供 Java control-plane 写入 `code_reference` 对话事件。

## 本地运行

```bash
bash ../../scripts/with-env.sh pnpm --filter @vibe-work/pi-agent dev
```

默认端口：`8357`。

## 配置

优先从仓库根目录 `.env` 读取：

- `PI_AGENT_PORT`
- `PI_AGENT_MODE`
- `PI_AGENT_PROVIDER`
- `PI_AGENT_MODEL`
- `PI_AGENT_API_BASE_URL`
- `PI_AGENT_API_KEY`
- `PI_AGENT_TIMEOUT_MS`

`PI_AGENT_API_KEY` 只允许进入本地 `.env` 或运行环境变量，不提交到 Git。

## Session Transcript

- `POST /v1/planning/build` 支持可选 `sessionKey`。
- 每次 planning 会按 `sessionKey` 追加到 JSONL transcript：
  - 默认目录：`.pi-bot/sessions/transcripts`
  - 可配置：`PI_AGENT_TRANSCRIPT_DIR`
