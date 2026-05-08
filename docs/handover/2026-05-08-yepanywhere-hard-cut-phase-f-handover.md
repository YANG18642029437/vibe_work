# 2026-05-08 yepanywhere 语义硬切 F 关卡交接说明

## 交接范围

本次交接覆盖 hard-cut 执行计划 F 关卡：

1. 文档收口（spec/plan/handover/summary）。
2. 端到端 smoke 脚本（项目 -> session -> 消息 -> 重连 -> 接管）。
3. 活跃文档中的旧协议示例清理。
4. 最终验收步骤与排查清单。

## 新增与更新文件

- 新增：
  - `examples/smoke-session-runtime.sh`
  - `docs/summaries/2026-05-08-yepanywhere-hard-cut-phase-f-summary.md`
  - `docs/handover/2026-05-08-yepanywhere-hard-cut-phase-f-handover.md`
- 更新：
  - `README.md`
  - `docs/summaries/2026-05-07-task-6-provider-real-chain-summary.md`
  - `docs/handover/2026-05-07-task-6-provider-real-chain-handover.md`
  - `docs/superpowers/specs/2026-05-08-yepanywhere-hard-cut-design.md`
  - `docs/superpowers/plans/2026-05-08-yepanywhere-hard-cut-execution-plan.md`

## 本地验收步骤（最终版）

1. 启动 `agent-dialog`：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

2. 启动 `control-plane`：

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

3. 运行端到端 smoke：

```bash
bash ./examples/smoke-session-runtime.sh
```

可选强校验（要求 assistant 必须产出正文）：

```bash
REQUIRE_SUCCESSFUL_ASSISTANT=true \
bash ./examples/smoke-session-runtime.sh
```

4. 打开 Web：

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

5. 手工验证：
   - 打开项目工作台后，左侧 SSE 从 `connecting` 进入 `connected`。
   - 发送消息后看到 `message.user -> turn.started -> assistant.delta/assistant.message -> turn.completed`。
   - 第二个浏览器打开同项目时，第一个浏览器收到 `browser.takeover`。

## 高频问题排查

### 1) 左侧状态长期“重连中”且角标 `failed`

优先检查：

1. 浏览器控制台是否有跨域错误（CORS）。
2. `agent-dialog` 日志是否出现 provider 启动失败（`codex`/`claude` 可执行文件、凭证、参数问题）。
3. SSE 流是否被旧浏览器接管事件主动关闭（`browser.takeover`）。

快速定位命令：

```bash
curl -i "http://127.0.0.1:8787/v1/sessions/<sessionId>/events/stream?browserClientId=browser_debug"
```

若返回不是 `text/event-stream` 或无持续输出，先修复 agent-dialog 链路。

### 2) 发送消息后立刻失败

通常是 provider 运行失败而非 Web 输入框问题。检查：

1. `agent-dialog` 终端日志中的 `error` 事件。
2. 是否把容器路径传给了宿主机 provider。
3. 当前 provider 是否可在本机执行（`codex app-server`、`claude` SDK）。

### 3) 重连后没有 replay 历史事件

确认：

1. 重连请求是否携带 `Last-Event-ID`。
2. `Last-Event-ID` 是否小于当前 `latestSeq`。
3. replay buffer 是否已被覆盖（默认容量 200）。

### 4) 一个项目出现多个会话

当前约束是单项目单 session。若观察到多个，优先核对：

1. 是否重复创建了项目（不同 `projectId`）。
2. 是否误用了直连 `POST /v1/sessions`（应由 control-plane 统一管理）。
3. `POST /projects/{projectId}/session` 是否返回同一个 `agentDialogSessionId`。

## 说明

此阶段不引入 token 安全设计；当前内部项目优先功能闭环。后续可在 `runtimeAccess` 基础上补浏览器限时凭证与服务端鉴权。
