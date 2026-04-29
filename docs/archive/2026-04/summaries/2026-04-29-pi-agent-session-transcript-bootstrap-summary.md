# pi-agent session/transcript 启动闭环完成总结

日期：2026-04-29

## 背景

`apps/pi-agent` 已具备独立 planning 能力，但缺少最小 session/transcript 记录。为后续对齐 `pi-mono` 的 session/transcript/resource/tool 演进，需要先建立可验证的基础闭环。

## 完成内容

1. `apps/pi-agent`：
   - `POST /v1/planning/build` 支持可选 `sessionKey`。
   - `PlanningBuildResponse` 回显 `sessionKey`。
   - 新增 `TranscriptStore`，按 `sessionKey` 将 planning 结果追加写入 JSONL。
   - 新增 `PI_AGENT_TRANSCRIPT_DIR` 配置，默认 `.pi-bot/sessions/transcripts`。
2. `apps/control-plane-java`：
   - `PiAgentPlanningClient` 请求体增加 `sessionKey`，默认按 `project_<projectId>__task_<taskId>` 生成，便于跨链路追踪。
3. 测试覆盖：
   - `apps/pi-agent/src/planning.test.ts` 新增 transcript 落盘测试。
   - `AiPlanningSupportTest` 新增 `sessionKey` 请求体断言。
4. 工程治理：
   - 根目录 `.gitignore` 增加 `.pi-bot/`，避免 transcript 本地文件污染 Git 工作区。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：

- `pi-agent test`：通过。
- `pi-agent build`：通过。
- `control-plane-java test`：通过。
- `control-plane-java build`：通过。
- `web test`：通过。
- `web build`：通过。
- `git diff --check`：通过。

## 结论

本阶段完成了 `pi-agent -> transcript` 的最小闭环，并打通了 `Java sessionKey -> pi-agent 请求 -> transcript 落盘` 的可追踪链路。后续可在此基础上继续扩展 transcript 回放、streaming 事件和 session 生命周期管理。

## 提交记录

- commit：`28bb40c`（`feat: add pi-agent session transcripts`）
- 分支：`codex/coze-mvp-foundation`
