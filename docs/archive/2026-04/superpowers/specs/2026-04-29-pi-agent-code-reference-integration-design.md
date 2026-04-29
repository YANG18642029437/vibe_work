# pi-agent 结构化 code_reference 集成设计文档

日期：2026-04-29

## 背景

当前项目对话流里的 `code_reference` 主要由 Java control-plane 基于 command 文本做保守推断（如命中 `index.html`）。该方式能工作，但和 Coze 式“Agent 在对话里显式引用文件上下文”的目标相比，仍缺少 `pi-agent -> control-plane -> conversation` 的结构化链路。

## 目标

1. `apps/pi-agent` 在 `POST /v1/planning/build` 响应中增加结构化 `codeReferences` 字段。
2. Java `PiAgentPlanningClient` 解析 `codeReferences` 并写入 `AiPlanning`。
3. `ProjectTaskController` 在写入规划对话事件时优先使用结构化引用生成 `code_reference`。
4. 保持现有 API 对外兼容，不改变前端请求参数和数据库结构。

## 非目标

1. 不引入 streaming/SSE。
2. 不改 task conversation 表结构。
3. 不要求 LLM provider 必须返回 `codeReferences`；缺失时允许自动回退到 command 推断。

## 方案

### 1. pi-agent 响应扩展

`PlanningBuildResponse` 新增：

```json
{
  "codeReferences": [
    { "path": "index.html", "source": "rule_based_template" }
  ]
}
```

约束：

1. `path` 必填，空值丢弃。
2. `source` 缺省时补 `pi_agent_planning`。
3. 若 `codeReferences` 为空，回退使用 command 推断（`index.html`、`README.md`、`package.json`、`src/main.ts`）。

### 2. Java planning 结构扩展

`AiPlanningSupport.AiPlanning` 增加 `codeReferences` 字段（`List<CodeReference>`），并保留旧构造调用兼容：

1. 旧五参数构造仍可用。
2. 若未显式提供引用，自动由 command 推断。

### 3. 对话事件写入

`ProjectTaskController#appendPlanningConversationEvents` 改为遍历 `planning.codeReferences()` 写入：

```text
path=<path> | source=<source>
```

这样在 `ai-chat`、`ai-run`、`ai-plan` 三条规划路径里，`code_reference` 的来源优先由 `pi-agent` 控制。

### 4. LLM provider 提示词更新

`openai-compatible-provider` 的系统提示新增 `codeReferences` 输出说明，使 provider 在可行时直接返回结构化文件引用。

## 测试策略

1. `apps/pi-agent`：
   - 更新 `planning.test.ts`，断言 rule-based 响应包含 `codeReferences`。
2. `apps/control-plane-java`：
   - 更新 `AiPlanningSupportTest`，断言 `pi-agent` 响应中的 `codeReferences` 被解析。
   - 新增 `ProjectTaskControllerTest`，断言 structured references 会生成 `code_reference` 对话事件。
3. 全量回归：
   - `pi-agent test/build`
   - `control-plane-java test/build`
   - `web test/build`
   - `git diff --check`

## 验收标准

1. `pi-agent /v1/planning/build` 返回 `codeReferences`。
2. Java `ai-chat/ai-run/ai-plan` 规划消息可使用结构化 `codeReferences` 生成对话事件。
3. provider 未返回 `codeReferences` 时仍能通过 command 推断保持兼容。
4. 前后端构建与测试通过。
