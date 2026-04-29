# 2026-04-29 pi-agent 接入设计

## 1. 背景

当前 `vibe_work` 已经具备 Coze Code 风格工作台的最小闭环：

1. `apps/web` 提供用户工作台，包含项目、任务、AI 输入、文件、日志、预览和部署入口。
2. `apps/control-plane-java` 负责项目/任务账本、sandbox 编排、执行状态、部署记录和对话时间线。
3. `apps/runtime-agent` 在 sandbox 容器内执行文件操作、命令和日志读取。
4. `POST /tasks/{id}/ai-run` 当前仍由 Java 内部 `AiPlanningSupport` 完成远程模型调用、JSON 解析和 rule-based fallback。

用户希望将 AI 相关能力从 Java 控制面抽离，并参考从 Coze 拷出的 `coze-cli-source` 中 `pi-agent` 模板的设计，建立独立的 `pi-agent` 服务。后续 `pi-agent` 的架构演进必须补充一手参考 `https://github.com/badlogic/pi-mono`，把 `pi-mono` 的 Agent runtime、session、tools、resources 和 streaming event 概念转化为 `vibe_work` 可验证的小闭环。

## 2. pi-mono 与 Coze pi-agent 模板观察结论

`/Users/yangyongxiang/Downloads/coze-cli-source/lib/__templates__/pi-agent` 展示的是一个完整的 Agent Host 模板，而不只是模型代理。它的主要设计点如下：

1. 宿主层和 Agent 能力层分离：
   - `src/`：负责配置、channel、session、dashboard、runtime 装配。
   - `pi-resources/`：负责 SYSTEM、skills、extensions、prompts 等长期 Agent 能力。
2. 所有入口统一成 `BotMessage`：
   - 飞书、微信、Dashboard 都先归一成统一消息协议，再交给 runtime。
3. `PiAgentRuntime` 包装 `@mariozechner/pi-coding-agent`：
   - 支持 `run`、`stream`、`abortSession`、`resetSession`、`listSessionKeys`。
4. 模型/provider 从 `workspace/config.json` 读取：
   - 支持自定义 provider、baseUrl、apiKey、headers、modelOverrides、compat。
   - 支持 `${ENV_NAME}` 环境变量替换。
5. session 可恢复：
   - `sessionKey -> sessionFile` 写入 `.pi-bot/sessions/index.json`。
   - transcript 写入 `.pi-bot/sessions/transcripts/*.jsonl`。
   - reset 后旧 transcript 进入 archive。
6. Dashboard 同进程提供调试控制台：
   - 模型选择、channel 配置、聊天历史、SSE/WS 流式聊天。
7. `pi-resources` 是推荐扩展点：
   - 长期行为优先写 `pi-resources/SYSTEM.md`。
   - 可复用能力写 `skills`、`prompts`、`extensions`。
   - 只有平台协议、session、config、dashboard 这类宿主职责才改 `src/`。

对 `vibe_work` 的启发是：`pi-agent` 应该作为独立 Agent 服务存在，Java 控制面只通过领域 API 请求规划结果，不直接管理模型协议、prompt、provider key 或 Agent runtime。

### 2.1 pi-mono 架构约束

`https://github.com/badlogic/pi-mono` 是后续 `apps/pi-agent` runtime 化的一手架构参考。Coze 模板依赖的 `@mariozechner/pi-ai` 与 `@mariozechner/pi-coding-agent` 来自同一 Pi 体系，因此本项目不能只把 Coze 模板当作黑盒脚手架，而要显式保留 Pi 体系的边界：

1. `pi-ai`：模型、provider、消息和流式响应的基础抽象参考。
2. `pi-agent-core`：Agent runtime、resource、tool、session 等核心概念参考。
3. `pi-coding-agent`：面向代码任务的 session、transcript、workspace、tool calling 和 coding loop 参考。
4. `apps/pi-agent`：本项目自己的 Agent Host，负责把上述能力包装成稳定领域 API，而不是把 Pi 包的内部接口直接暴露给 Java 或前端。

自动化和后续实现必须遵守：

1. 涉及 `runtime/`、session、transcript、tool registry、resource loader、streaming events、Dashboard 的设计，先查 `pi-mono` 和 Coze `pi-agent` 模板，再写本项目设计/plan。
2. 不允许把 provider/prompt/session/tools 重新散落回 Java control-plane。
3. 不直接照搬完整 `pi-mono` 或 Coze 模板；每阶段只提取能被本项目 API、测试和页面验证闭环证明的最小能力。
4. 对外长期保持 `apps/control-plane-java -> apps/pi-agent -> runtime/tools/provider` 的边界，前端不直接访问 provider 或 Pi runtime。

## 3. 目标

1. 新增独立服务 `apps/pi-agent`。
2. 将 Java 控制面中的 AI planning、provider 调用、prompt 约束、JSON 解析和 fallback 从 `AiPlanningSupport` 中抽离。
3. 保持现有用户入口兼容：
   - 前端仍调用 `POST /tasks/{id}/ai-run`。
   - Java 仍负责 sandbox 执行、任务状态、日志、文件、预览和对话时间线持久化。
4. `pi-agent` 第一阶段先提供 headless planning API。
5. 后续以 `pi-mono` 为一手参考，逐步引入 `pi-coding-agent` runtime、resources、tools、session、streaming events 和 Dashboard。

## 4. 非目标

1. 第一阶段不直接搬运完整 Coze `pi-agent` 模板或 `pi-mono` 仓库实现。
2. 第一阶段不接飞书、微信或外部 channel。
3. 第一阶段不做 Dashboard。
4. 第一阶段不改变前端用户工作流。
5. 第一阶段不让 `apps/web` 直接访问 `pi-agent`。
6. 第一阶段不把模型密钥暴露给 Java 控制面或前端。

## 5. 命名与目录

服务目录：

```text
apps/pi-agent/
```

建议 package name：

```text
@vibe-work/pi-agent
```

默认端口：

```text
8357
```

长期目录结构建议：

```text
apps/pi-agent/
  package.json
  tsconfig.json
  src/
    server.ts
    config.ts
    planning/
      planning-controller.ts
      planning-service.ts
      planning-schema.ts
      rule-based-planner.ts
    providers/
      openai-compatible-provider.ts
      provider-registry.ts
    runtime/
      pi-runtime.ts
    sessions/
    tools/
    events/
  pi-resources/
    SYSTEM.md
    prompts/
    skills/
    extensions/
```

## 6. 总体架构

```text
apps/web
  -> apps/control-plane-java
    -> apps/pi-agent
      -> provider / pi runtime / resources / tools
    -> apps/runtime-agent
```

职责边界：

1. `apps/web`
   - 只负责用户界面。
   - 不知道模型、provider、prompt、PI key。
2. `apps/control-plane-java`
   - 负责项目、任务、sandbox、执行、日志、文件、预览、部署、对话时间线。
   - 只调用 `pi-agent` 的领域接口。
   - 不直接调用 OpenAI Compatible provider。
3. `apps/pi-agent`
   - 负责 AI planning。
   - 负责 provider 配置和密钥。
   - 负责 prompt、JSON schema、fallback。
   - 后续负责 tools、skills、extensions、session。
4. `apps/runtime-agent`
   - 只负责容器内文件、命令和日志。

## 7. Java 与 pi-agent 的接口契约

### 7.1 健康检查

```http
GET /healthz
```

响应：

```json
{
  "status": "ok",
  "service": "pi-agent"
}
```

### 7.2 构建执行规划

```http
POST /v1/planning/build
```

请求：

```json
{
  "projectId": "project_123",
  "taskId": "task_123",
  "prompt": "生成一个 landing page",
  "context": {
    "projectType": "web",
    "taskTitle": "首页生成",
    "files": [],
    "logs": [],
    "latestPlanning": null
  }
}
```

响应：

```json
{
  "mode": "pi-llm",
  "prompt": "生成一个 landing page",
  "strategy": "html_landing_page",
  "steps": ["分析需求", "生成页面文件", "返回可执行命令"],
  "command": "printf '<!doctype html><html><body><h1>Hello</h1></body></html>' > index.html",
  "provider": "coze",
  "model": "glm-4-7-251222",
  "latencyMs": 1200
}
```

错误响应：

```json
{
  "error": {
    "code": "PI_PLANNING_FAILED",
    "message": "failed to build planning"
  }
}
```

### 7.3 响应字段约束

1. `command` 必须是单条 shell 命令。
2. `command` 不能为空。
3. `steps` 不能为空，最少 1 条。
4. `strategy` 使用 `snake_case`。
5. `mode` 可选值：
   - `pi-llm`
   - `pi-rule-based`
   - `pi-mock`
6. 第一阶段仍保持 Java 对外返回结构兼容：
   - `planning + execution`

## 8. 配置约定

### 8.1 Java 控制面配置

新增：

```env
PI_AGENT_ENABLED=true
PI_AGENT_BASE_URL=http://127.0.0.1:8357
PI_AGENT_TIMEOUT_MS=15000
```

逐步废弃 Java 内的：

```env
AI_ENABLED
AI_BASE_URL
AI_API_KEY
AI_MODEL
AI_TIMEOUT_MS
```

过渡期可以保留旧配置作为 fallback，但不再作为长期方向。

### 8.2 pi-agent 配置

第一阶段建议使用环境变量：

```env
PI_AGENT_PORT=8357
PI_AGENT_MODE=llm
PI_AGENT_PROVIDER=openai-compatible
PI_AGENT_MODEL=codex
PI_AGENT_API_BASE_URL=http://127.0.0.1:8317/v1
PI_AGENT_API_KEY=your-api-key
PI_AGENT_TIMEOUT_MS=15000
```

第二阶段引入 `config.json`：

```json
{
  "agents": {
    "defaults": {
      "model": {
        "primary": "coze/glm-4-7-251222"
      },
      "thinkingLevel": "medium",
      "workspace": "."
    }
  },
  "models": {
    "providers": {
      "coze": {
        "api": "openai-completions",
        "baseUrl": "${COZE_INTEGRATION_MODEL_BASE_URL}",
        "apiKey": "${COZE_WORKLOAD_IDENTITY_API_KEY}",
        "models": [
          {
            "id": "glm-4-7-251222",
            "name": "GLM 4.7",
            "reasoning": false,
            "input": ["text"],
            "contextWindow": 200000,
            "maxTokens": 8192
          }
        ]
      }
    }
  }
}
```

## 9. fallback 策略

fallback 应优先收敛在 `apps/pi-agent` 内，而不是继续留在 Java 中。

建议策略：

1. `pi-agent` 启用 LLM 且 provider 可用：
   - 返回 `mode=pi-llm`。
2. provider 超时、返回非法 JSON、缺少 command：
   - `pi-agent` 内部回退 rule-based。
   - 返回 `mode=pi-rule-based`。
3. `pi-agent` 服务不可用：
   - Java 过渡期可保留极简本地 fallback。
   - 长期应返回明确错误，让系统可观测，而不是静默生成低质量命令。

## 10. 安全与密钥

1. provider API key 只进入 `apps/pi-agent`。
2. Java 控制面不读取 provider key。
3. 前端不读取 provider key。
4. 文档和配置模板只写变量名，不写密钥明文。
5. 日志不得输出完整 key、Authorization header 或完整 provider 请求体。
6. planning 请求中如果带文件内容，需要限制文件数量、大小和敏感路径。

## 11. 实施阶段

### 阶段 1：headless planning service

目标：先完成抽离，不引入完整 pi runtime。

工作：

1. 新增 `apps/pi-agent`。
2. 实现 `GET /healthz`。
3. 实现 `POST /v1/planning/build`。
4. 将 Java `AiPlanningSupport` 改为调用 `PiAgentPlanningClient`。
5. 保持 `POST /tasks/{id}/ai-run` 对前端响应不变。
6. 将原 Java rule-based fallback 迁移到 `pi-agent`。

验收：

1. 前端 AI 执行入口可用。
2. Java 不再直接持有 provider baseUrl/apiKey/model。
3. `ai-run -> pi-agent -> sandbox -> files/logs/preview` 链路跑通。

### 阶段 2：引入 pi resources

目标：让 planning prompt、规则和扩展能力进入资源层。

工作：

1. 新增 `pi-resources/SYSTEM.md`。
2. 新增 planning prompt template。
3. 预留 `skills` 和 `extensions` 目录。
4. 明确资源优先级：
   - repo 内置资源为默认。
   - workspace `.pi` 后续可作为本地覆盖层。

验收：

1. planning 行为可以通过资源文件调整。
2. 不需要改 Java 即可更新 planning 规则。

### 阶段 3：引入 pi-coding-agent runtime

目标：从简单 LLM planning 升级为 Agent runtime。

工作：

1. 以 `pi-mono` 为一手参考，确认 `@mariozechner/pi-ai`、`pi-agent-core`、`pi-coding-agent` 的包边界和可用 API。
2. 引入 `@mariozechner/pi-coding-agent`。
3. 封装 `PiAgentRuntime`。
4. 支持 session key 和 transcript。
5. 注入 tools。
6. 支持 streaming 规划或执行过程事件。
7. 将 Pi runtime 内部事件映射为本项目对话事件，例如 `assistant_thought`、`file_read_event`、`code_reference`、`command_suggestion`、`runtime_command`、`runtime_output`。

验收：

1. `pi-agent` 可以维持 task/session 上下文。
2. 可以在 task 多轮对话中复用上下文。
3. Java 控制面仍只调用稳定领域 API。

### 阶段 4：Dashboard 与可观测性

目标：提供本地调试面板和运行观测。

工作：

1. 增加 Dashboard。
2. 展示 provider、模型、planning 请求、planning 结果、错误和 fallback。
3. 支持本地 mock planning。
4. 支持查看 session/history。

验收：

1. 开发者可在 Dashboard 验证 pi-agent 行为。
2. 生产链路仍通过 Java 控制面进入，不让前端绕过 Java。

## 12. Java 改造点

当前：

```text
ProjectTaskController
  -> AiPlanningSupport
    -> OpenAI Compatible provider
  -> TaskExecutionBiz
```

目标：

```text
ProjectTaskController
  -> AiPlanningSupport
    -> PiAgentPlanningClient
      -> apps/pi-agent
  -> TaskExecutionBiz
```

长期可以将 `AiPlanningSupport` 重命名为更准确的 `TaskPlanningService`，但第一阶段不强制改名，降低影响面。

## 13. 对外用户体验

前端无需感知 `pi-agent`。

用户仍然看到：

1. 输入自然语言需求。
2. 点击 AI 执行或先规划。
3. 页面展示 planning strategy、steps、command。
4. sandbox 执行后刷新文件、日志、预览和部署入口。
5. 对话时间线记录 prompt、plan、command、result。

## 14. 验证策略

### 单元测试

1. `pi-agent` planning schema 校验。
2. `pi-agent` rule-based fallback。
3. `PiAgentPlanningClient` 成功、超时、错误响应。

### 集成测试

1. 启动 `pi-agent` mock mode。
2. 启动 Java control-plane。
3. 调用 `POST /tasks/{id}/ai-run`。
4. 确认 `planning.mode` 来自 `pi-agent`。

### Docker/K8s smoke

涉及 sandbox 执行链路，必须验证：

1. 创建 project/task。
2. 通过 AI 执行生成 `index.html`。
3. 读取 task files。
4. 读取 task logs。
5. 读取 task preview。
6. 删除 sandbox。

## 15. 风险与应对

1. 风险：一次性搬入完整 `pi-agent` 模板导致范围过大。
   - 应对：第一阶段只做 headless planning API。
2. 风险：Java 和 pi-agent 双方都保留 fallback，行为不一致。
   - 应对：fallback 迁移到 pi-agent，Java 仅保留过渡期兜底。
3. 风险：planning command 质量不稳定。
   - 应对：强 schema 校验、命令限制、失败回退、测试覆盖。
4. 风险：provider key 泄露。
   - 应对：key 只进 pi-agent 环境变量，禁止日志打印。
5. 风险：多服务启动复杂。
   - 应对：在根目录 scripts 中新增统一启动脚本，后续再接入 `.env`。

## 16. 推荐下一步

下一阶段建议先做执行计划文档：

```text
docs/superpowers/plans/2026-04-29-pi-agent-integration.md
```

随后按阶段 1 实现最小闭环：

```text
apps/pi-agent /healthz
apps/pi-agent /v1/planning/build
Java PiAgentPlanningClient
POST /tasks/{id}/ai-run 保持兼容
```

完成后再按 `pi-mono` 架构约束评估是否引入完整 `pi-coding-agent` runtime。
