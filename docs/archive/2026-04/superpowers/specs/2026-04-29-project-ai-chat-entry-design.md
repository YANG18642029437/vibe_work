# 项目级 AI 对话入口设计文档

日期：2026-04-29

## 背景

当前 `apps/web` 已调整为 Coze 式三栏工作台，但自然语言输入仍强依赖“先选择或创建 task，再对 task 执行 AI”。这会让用户感受到任务式后台系统，而不是项目内连续对话式编程。

Coze 项目页的主路径是：

```text
进入项目 -> 直接输入需求 -> Agent 规划/执行/读写文件 -> 文件树/预览/部署联动更新
```

本阶段目标是补一个最小可验证的 project-level AI chat 入口，让用户在项目对话框中直接发送需求。系统内部仍可创建 task 作为执行账本，但 task 不再是用户启动对话的前置步骤。

## 主后端约束

`apps/control-plane-java` 是唯一主后端。历史 TypeScript `apps/control-plane` 已按用户要求删除，后续新 API、测试、文档和验证都以 Java control-plane 为准。

## 目标

1. Java 后端新增 API：`POST /projects/:projectId/ai-chat`。
2. API 接收项目级 prompt，自动创建一个 follow-up task。
3. API 复用现有 Java `ai-plan/ai-run` 能力：
   - `mode=run`：规划后立即执行，返回 `planning + execution + sandbox`。
   - `mode=plan`：只生成规划，返回 `planning`，不创建 sandbox、不执行命令。
4. 前端项目对话输入增加主按钮“发送”，调用项目级 AI chat，而不是要求用户先手动创建 task。
5. 成功后前端自动选中新 task，并刷新对话、文件、日志、任务流水、运行面板。

## 非目标

1. 不新增 project-level 独立 conversation 表。
2. 不迁移已有 task conversation 存储结构。
3. 不实现真正流式 SSE/WebSocket。
4. 不实现多模型选择器或上下文文件选择器。
5. 不改变 sandbox、runtime-agent、pi-agent 的部署模型。
6. 不恢复或继续维护历史 TypeScript control-plane。

## API 设计

### 请求

```http
POST /projects/:projectId/ai-chat
content-type: application/json

{
  "prompt": "帮我把首页改成销售助手落地页",
  "mode": "run",
  "sandboxId": "sandbox_optional",
  "image": "runtime:local",
  "ttlSeconds": 60,
  "timeoutMs": 1000
}
```

字段说明：

- `prompt`：必填，非空字符串。
- `mode`：可选，`run` 或 `plan`，默认 `run`。
- `sandboxId/image/ttlSeconds/timeoutMs`：沿用 task AI run 参数。

### 响应

`mode=run`：

```json
{
  "project": {},
  "task": {},
  "tasks": [],
  "mode": "run",
  "planning": {},
  "sandbox": { "sandboxId": "sandbox_x", "created": true },
  "execution": {
    "command": "printf ...",
    "exitCode": 0,
    "stdout": "",
    "stderr": "",
    "durationMs": 3,
    "truncated": false
  }
}
```

`mode=plan`：

```json
{
  "project": {},
  "task": {},
  "tasks": [],
  "mode": "plan",
  "planning": {}
}
```

## 任务标题生成

后端根据 prompt 生成内部 task title：

```text
AI 对话：{prompt 前 24 个字符}
```

如果 prompt 更长，追加省略号。标题只是后台任务流水展示，不作为用户主操作入口。

## Java 后端实现

在 `ProjectTaskController` 中新增：

```text
@PostMapping("/projects/{id}/ai-chat")
```

并新增 DTO：

```text
ProjectAiChatRequest
```

流程：

1. `projectTaskService.getProject(projectId)` 校验项目。
2. 校验 `prompt` 非空，校验 `mode` 为 `run/plan`。
3. `projectTaskService.createTask(projectId, title, prompt)` 创建后台 task。
4. `aiPlanningSupport.build(task, prompt)` 规划，优先走 `pi-agent`。
5. `taskConversationService.append(...)` 写入 prompt/plan。
6. `mode=plan` 返回 task 与 planning。
7. `mode=run` 通过 `TaskExecutionBiz.executeTaskCommand(...)` 执行。

复杂 SQL 不涉及本阶段；不新增 MyBatis XML。

## 前端实现

### API 层

`apps/web/src/lib/workbench/api.ts` 新增：

```ts
runProjectAiChat(projectId, { prompt, mode?: "run" | "plan" })
```

类型定义新增：

```ts
ProjectAiChatResult
```

### Hook

`use-workbench-page.ts` 新增 `sendProjectMessageWithAi`：

1. 要求 `selectedProject` 存在。
2. 使用 `aiPrompt.trim()` 作为 prompt。
3. 调用 `runProjectAiChat(selectedProject.projectId, { prompt, mode: "run" })`。
4. 用响应中的 `tasks` 更新任务流水。
5. 自动选中响应 task。
6. 写入 `aiPlanning`、`command`、`execution`。
7. 若 task 有 sandbox，则刷新 logs、files。
8. 刷新该 task conversation。

### UI

`ProjectConversationPanel` 底部保留现有高级按钮，但新增一个主按钮：

```text
发送
```

该按钮用于项目级对话入口。`AI 生成计划`、`确认并执行计划`、`AI 执行`、`运行任务` 作为当前 task 的高级操作继续保留。

## 测试策略

1. Java control-plane：
   - controller 单元测试验证 `run` 模式创建 task、调用 planning、执行 command，并返回 tasks。
   - controller 单元测试验证 `plan` 模式不调用 `TaskExecutionBiz`。
   - 空 prompt 返回 `INVALID_REQUEST`。
2. Web：
   - App 测试验证点击“发送”会调用 `/api/projects/:id/ai-chat`。
   - 成功后选中新 task，显示新 conversation、文件和日志。
3. 构建：
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `cd apps/control-plane-java && mvn -pl control-plane-app -am test`
   - `cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package`

## 验收标准

1. 项目工作台中，用户不需要先创建 task，也能在对话输入框发送需求。
2. 发送后后台自动新增 task，并在任务流水中可见。
3. 主区域展示新 task 的 conversation、planning、文件、日志。
4. Java 后端提供 `POST /projects/:id/ai-chat`，前端通过同一路径访问。
5. 文档、测试、构建、总结、handover、commit、push 全部完成。
