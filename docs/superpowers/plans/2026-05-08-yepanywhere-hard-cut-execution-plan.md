# yepanywhere 语义硬切执行计划（agent-dialog + web + control-plane）

日期：2026-05-08  
分支：`codex/redesign-implementation-plan-20260506`

## 1. 计划目标

在不改变 control-plane 对外 API 路径的前提下，一次性将运行时语义硬切到 yepanywhere 核心模型：

1. server-owned process
2. 单 session 持续入队
3. `subscribe -> connected -> replay -> live`
4. 会话默认值 + 单条覆盖值
5. 状态与 transcript 恢复能力落地 `/workspace/.agent-state/`

## 2. 验收总原则

1. 每个关卡都要有可直接执行的本地命令。
2. 每个关卡完成后可单独回归，不依赖后续未完成项。
3. 代码与文档同步更新，不允许“实现了但文档没改”。

## 3. 关卡拆分

## 关卡 A：协议硬切（后端先落）

- [x] A1. `control-plane` session DTO 新增 `runtimeDefaults` 与 `capabilities`
- [x] A2. `agent-dialog` `POST /v1/sessions` 请求体切到 `stateRoot + defaults`
- [x] A3. `agent-dialog` `POST /messages` 切到 `input + overrides + client`
- [x] A4. `runnerMode` 枚举仅保留 `codex_app_server|claude_sdk|fake`

验收命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

手工验收：

```bash
curl -sS -X POST http://127.0.0.1:8080/projects/<projectId>/session \
  -H 'content-type: application/json' \
  -d '{"browserClientId":"browser_a"}'
```

预期：响应包含 `runtimeDefaults`、`capabilities`。

执行记录（2026-05-08）：

1. `control-plane`：
   - `ProjectSessionView` 新增 `runtimeDefaults/capabilities` 输出。
   - `AgentSessionService` 固化默认值：`model=default`、`permissionMode=acceptEdits`、`thinkingEnabled=true`。
   - `AgentSessionService` -> `agent-dialog` 创建请求新增 `stateRoot=/workspace/.agent-state` 与 `defaults`。
2. `agent-dialog`：
   - `POST /v1/sessions` 强制新请求体：`stateRoot + defaults`。
   - `POST /v1/sessions/{id}/messages` 强制新请求体：`messageId + input + overrides + client`。
   - `queueMessage` 返回 `queuedPosition` 与 `effective`。
3. `web`：
   - `control-plane` 会话响应类型补齐 `runtimeDefaults/capabilities`。
   - `sendAgentMessage` 改为发送新消息体（`input + overrides + client`）。
4. 验证通过：
   - `pnpm --dir apps/agent-dialog test`
   - `pnpm --dir apps/agent-dialog typecheck`
   - `pnpm --dir apps/web test`
   - `pnpm --dir apps/web typecheck`
   - `bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test`

## 关卡 B：状态落盘到 `/workspace/.agent-state/`

- [x] B1. `agent-dialog` 创建 session 时初始化状态目录和文件
- [x] B2. 持久化 `externalSessionId`、`runtimeDefaults`、`browserLease`
- [x] B3. 持久化 `history-inputs` 与 `process-state`
- [x] B4. provider 环境变量映射到 `.agent-state` 子目录

验收命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
```

手工验收：

```bash
ls -la /workspace/.agent-state
cat /workspace/.agent-state/session.json
cat /workspace/.agent-state/runtime-defaults.json
```

预期：文件存在且字段完整。

执行记录（2026-05-08）：

1. `agent-dialog` 新增 `runtime-state-store`：
   - 创建 session 时初始化：
     - `session.json`
     - `runtime-defaults.json`
     - `browser-lease.json`
     - `process-state.json`
     - `history-inputs.json`
     - `transcript-index.json`
     - `codex/`、`claude/`、`yep/`
2. `DialogProcess`：
   - 消息入队时落盘 `history-inputs.json`
   - 状态切换时落盘 `process-state.json`
   - 捕获到 `externalSessionId` 后同步写入 `session.json` 与 `process-state.json`
3. `session-subscription`：
   - 浏览器接管时落盘 `browser-lease.json`
4. provider 环境映射：
   - `CODEX_HOME=<stateRoot>/codex`
   - `CLAUDE_CONFIG_DIR=<stateRoot>/claude`
   - `YEP_ANYWHERE_DATA_DIR=<stateRoot>/yep`
   - Codex/Claude provider 启动前确保目录存在
5. control-plane（fake sandbox 本地调试增强）：
   - 默认 workspace 根目录：`/tmp/vibe-work-web-projects`
   - 默认 state root：`/tmp/vibe-work-web-projects/.agent-state`
   - 避免本机调试时写入 `/workspace/*` 导致 `ENOENT/EACCES`

## 关卡 C：SSE 事件与状态机硬切

- [x] C1. 事件类型统一为 `assistant.delta` 等目标命名
- [x] C2. 建连顺序改为 `subscribe -> connected -> replay -> live`
- [x] C3. 新浏览器接管旧浏览器触发 `browser.takeover`
- [x] C4. `DialogProcess` 状态机对齐 `idle/running/waiting_approval/failed`

验收命令：

```bash
pnpm --dir apps/agent-dialog test
```

手工验收：

1. 浏览器 A 打开项目页并连上 SSE。  
2. 浏览器 B 打开同项目。  
3. 观察 A 收到 `browser.takeover` 并断流，B 正常接管。

执行记录（2026-05-08）：

1. `agent-dialog` 事件命名切换：
   - `turn.started`
   - `message.user`
   - `assistant.delta`
   - `assistant.message`
   - `tool.started`
   - `tool.output`
   - `approval.requested`
   - `approval.resolved`
   - `turn.completed`
   - `browser.takeover`
2. `web` 事件订阅和 reducer 同步切换到 dot-style 事件名。
3. `subscribe -> connected -> replay -> live` 顺序保持不变，`connected` 后 replay 历史事件。
4. `DialogProcess` 运行态从 `in_turn` 对齐为 `running`（其余保持 `idle/waiting_approval/failed` 语义）。

## 关卡 D：Web 对话区交互硬切

- [ ] D1. 输入区改为“输入框下工具条”布局
- [ ] D2. 回车发送 + Shift+Enter 换行
- [ ] D3. 运行中发送按钮切中断按钮
- [ ] D4. 展示思考块、工具块、上下文使用、错误块
- [ ] D5. 支持权限模式、模型选择、`/` 工具入口

验收命令：

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

手工验收：

1. 输入消息，看到 `assistant.delta` 流式输出。  
2. 运行中点击中断，收到对应状态事件。  
3. 切换权限模式后发送，观察本条消息生效配置。

## 关卡 E：默认值与单条覆盖闭环

- [ ] E1. 会话默认值初始化和展示
- [ ] E2. 单条消息覆盖 `model/permissionMode/thinkingEnabled`
- [ ] E3. 消息响应返回 `effectiveConfig`
- [ ] E4. replay 后仍能恢复当前默认值状态

验收命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/web test
```

手工验收：

1. 默认 `acceptEdits` 发送一条消息。  
2. 下一条临时切 `plan`。  
3. 观察事件和回执中 `effective` 已变化，后续仍可回默认。

## 关卡 F：端到端回归与文档收口

- [ ] F1. 更新 spec/plan/handover/summaries
- [ ] F2. 增加端到端 smoke 脚本（创建项目 -> 进入工作台 -> 发送 -> 重连 -> 接管）
- [ ] F3. 清理遗留旧协议描述和无效示例
- [ ] F4. 形成最终验收步骤与问题排查清单

验收命令：

```bash
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

## 4. 执行顺序约束

1. 必须按 A -> B -> C -> D -> E -> F 顺序推进。  
2. 每个关卡完成后先做本关卡回归，再进入下一关。  
3. 若某关卡阻塞，先写清阻塞原因和临时回退方案，再继续推进。  

## 5. 风险与回退

1. **风险：** 一次性硬切期间 Web 与 agent-dialog 可能短暂协议不匹配。  
   **回退：** 在同一分支内保留阶段性兼容适配（仅限本轮），待关卡 F 清理。

2. **风险：** provider 事件字段不稳定导致 UI 展示抖动。  
   **回退：** 先保证 envelope 与关键事件必达，详细字段按降级策略渲染。

3. **风险：** sandbox 重启后状态文件或 transcript 未恢复。  
   **回退：** 明确状态修复流程：重建 session 文件索引 -> thread/resume -> replay。
