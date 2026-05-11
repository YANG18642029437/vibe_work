# Process Queue Smoke

日期：2026-05-11  
状态：当前可执行

## 前置条件

- `agent-dialog` 运行在 `http://127.0.0.1:8787`。
- `control-plane` 运行在 `http://127.0.0.1:8080`。
- Web 运行在 `http://127.0.0.1:5173`。
- 如需验证 timeout，启动 `agent-dialog` 前设置 `AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS` 为大于 `0` 的毫秒值。

## 验证点

1. 在工作台连续发送两条消息，第二条进入排队状态。
2. 调用 `GET /v1/sessions/:sessionId/queue`，预期返回 `queuedCount >= 1`。
3. 在 Web 队列面板点击 queued run 的取消按钮，或调用 `DELETE /v1/sessions/:sessionId/queue/:runId`。
4. 再次调用 `GET /v1/sessions/:sessionId/queue`，预期 `queuedCount` 减少，transcript 中出现 `turn.completed status=cancelled`。
5. active run 超时后，Web 不再永久显示 `Task running`，queue 快照的 `lastRun.status` 为 `timeout`。
6. 超时或取消后继续发送新消息，预期 session 仍可继续运行。

## 常见失败点

- `GET /queue` 返回 404：确认 `agent-dialog` 已更新到包含 queue routes 的版本。
- Web 不刷新队列：检查 SSE 是否收到 `queue_changed`，再检查浏览器是否能访问 sandbox 内 `agent-dialog` base URL。
- 取消 active run 返回 409：active run 不能走 queue cancel，必须使用 `/interrupt`。
- timeout 不触发：确认 `AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS` 大于 `0`，默认值 `0` 表示关闭外层 timeout。
