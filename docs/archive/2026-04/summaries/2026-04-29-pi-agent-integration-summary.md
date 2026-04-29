# pi-agent 独立 AI planning 服务接入完成总结

日期：2026-04-29
分支：`codex/coze-mvp-foundation`

## 目标

根据 `2026-04-29-pi-agent-integration-design.md` 的阶段 1，新增独立 `apps/pi-agent` headless planning 服务，并让 Java control-plane 通过 `PiAgentPlanningClient` 调用它，保持前端 `ai-plan/ai-run` 用户体验兼容。

## 完成内容

1. 新增 `apps/pi-agent`：
   - `GET /healthz`
   - `POST /v1/planning/build`
   - `rule-based` / `mock` / `llm` 模式结构
   - planning 会把 `projectId/taskId/context` 拼入内部规划输入，响应仍保留用户原始 `prompt`
   - OpenAI-compatible provider 适配（`/responses` -> `/chat/completions`）
   - provider 失败时在 pi-agent 内回退 rule-based
   - `pi-resources/SYSTEM.md`
2. Java control-plane 接入：
   - 新增 `PiAgentPlanningClient`
   - 新增 `PI_AGENT_ENABLED`、`PI_AGENT_BASE_URL`、`PI_AGENT_TIMEOUT_MS`
   - `AiPlanningSupport` 在启用 pi-agent 时优先调用独立服务
   - `ProjectTaskController` 将 task 上下文传给 planning 支持层
3. 配置与文档：
   - 根脚本新增 `dev/build/test/start:pi-agent`
   - `.env.example` 新增 pi-agent 配置，并把旧 Java `AI_*` 标记为 deprecated
   - 更新 `AGENTS.md`、`README.md`、plans/summaries 索引和 handover
4. 2026-04-29 追加 pi-mono 架构约束：
   - `apps/pi-agent` 后续 runtime/session/tools/resources/Dashboard 演进必须以 `https://github.com/badlogic/pi-mono` 作为一手架构参考。
   - Coze `pi-agent` 模板继续作为产品化 Agent Host 参考，两者都必须转化为本项目可验证的小闭环，不能直接照搬完整平台。
   - 已同步更新 `AGENTS.md`、`README.md`、`pi-agent` 设计文档和 `vibe-work-agent` heartbeat prompt。

## 关键文件

- `apps/pi-agent/`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/PiAgentPlanningClient.java`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AiPlanningSupport.java`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`
- `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/config/VibeWorkProperties.java`
- `apps/control-plane-java/control-plane-app/src/main/resources/application.yml`
- `.env.example`
- `package.json`

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
```

结果：

1. `pi-agent test`：`tests 4`、`pass 4`。
2. `pi-agent build`：通过。
3. `web test`：`Test Files 2 passed`、`Tests 12 passed`。
4. `web build`：通过。
5. Java `mvn test`：`Tests run: 4, Failures: 0, Errors: 0, Skipped: 0`。
6. Java `mvn -DskipTests package`：通过。

## Smoke 记录

### pi-agent HTTP smoke

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent dev
curl -s http://127.0.0.1:8357/healthz
curl -s -X POST http://127.0.0.1:8357/v1/planning/build \
  -H 'content-type: application/json' \
  -d '{"projectId":"project_smoke","taskId":"task_smoke","prompt":"生成一个 html 页面"}'
```

结果：

- `/healthz` 返回 `{"status":"ok","service":"pi-agent"}`。
- `/v1/planning/build` 返回 `mode=pi-rule-based`、`strategy=html_scaffold`、`command` 非空。

### Java + pi-agent + K8s sandbox smoke

启动：

```bash
PI_AGENT_ENABLED=true
PI_AGENT_BASE_URL=http://127.0.0.1:8357
CONTROL_PLANE_PORT=8342
```

执行链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/files/read?path=index.html`
5. `GET /tasks/:id/logs`
6. `GET /tasks/:id/preview`
7. `DELETE /sandboxes/:sandboxId`

成功输出：

```json
{
  "projectId": "project_dcc6dc0e4aff",
  "taskId": "task_eb4b1efe2d0f",
  "sandboxId": "7d1305d2",
  "planningMode": "pi-rule-based",
  "planningStrategy": "html_scaffold",
  "exitCode": 0,
  "fileHasHtml": true,
  "logsTotal": 1,
  "previewStatus": "ready",
  "deleteSuccess": true
}
```

说明：本机 K8s 曾缓存旧的 `vibe-work-runtime-agent:local` 镜像，导致 `/workspace` 写入权限旧问题复现；已使用唯一 tag `vibe-work-runtime-agent:piagent-20260429` 重建镜像并完成 smoke。

## 下一步建议

1. 将 `PI_AGENT_MODE=llm` 的 provider smoke 纳入可选验证，确认真实 API key 场景。
2. 引入 `pi-resources/prompts`，把 planning prompt 从代码迁出。
3. 以 `pi-mono` 为一手参考，规划 `PiAgentRuntime`、session/transcript、tool registry、resource loader 和 streaming events 的最小落地路径。
4. 为 Java controller 增加接口级测试，覆盖 `ai-plan/ai-run -> pi-agent` 响应兼容。
