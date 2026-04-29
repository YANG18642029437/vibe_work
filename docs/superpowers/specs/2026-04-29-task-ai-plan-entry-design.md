# Task AI 先规划后执行入口设计

日期：2026-04-29

## 背景

当前工作台已具备 `POST /tasks/:id/ai-run`，可把自然语言直接转成命令并执行。  
为贴近 Coze Code 的操作心智（先看方案，再决定执行），需要补齐“只生成计划不执行”的最小闭环。

## 目标

1. 新增 task 级 AI 规划接口：`POST /tasks/:id/ai-plan`。
2. 新增前端交互按钮“AI 生成计划”，仅展示规划结果，不触发命令执行。
3. 规划结果仍写入对话时间线（`prompt` + `plan`），便于回溯。
4. TypeScript 与 Java 控制面保持接口语义一致。

## 非目标

1. 本阶段不引入人工审批状态机（如 `approved/rejected`）。
2. 不改造现有 `ai-run` 执行语义，仍保持“规划后立即执行”。
3. 不增加新的数据库表，仅复用当前 task 与对话记录结构。

## 接口设计

### POST /tasks/:id/ai-plan

请求体（最小）：

```json
{
  "prompt": "生成一个带标题的 index.html 页面"
}
```

规则：

1. `prompt` 可选；为空时回退到 `task.prompt`。
2. 如果请求和 task 都没有可用 prompt，返回 `INVALID_REQUEST`（400）。
3. task 不存在返回 `TASK_NOT_FOUND`（404）。

响应体：

```json
{
  "task": { "...": "TaskRecord" },
  "planning": {
    "mode": "rule-based",
    "prompt": "生成一个带标题的 index.html 页面",
    "strategy": "html_scaffold",
    "steps": ["..."],
    "command": "printf '<!doctype html>...' > index.html"
  }
}
```

行为约束：

1. `ai-plan` 不创建 sandbox，不调用 runtime。
2. 仅记录对话时间线：
   - `user/prompt`
   - `assistant/plan`

## 前端交互设计

1. 在执行区新增按钮“AI 生成计划”。
2. 点击后调用 `POST /tasks/:id/ai-plan`。
3. 页面展示 `planning.strategy / planning.steps / planning.command`。
4. 自动将 `planning.command` 回填到命令输入框，便于后续手动“运行任务”或“AI 执行”。
5. 保持与现有状态一致：清理上一次执行日志、文件列表、预览和部署视图，避免误读旧结果。

## 验证要求

1. TypeScript control-plane：
   - 新增 `ai-plan` 成功与失败测试。
2. Web：
   - API client 新增 `runTaskWithAiPlan` 测试；
   - 页面交互测试覆盖“AI 生成计划”按钮与规划渲染。
3. Java control-plane：
   - 模块测试与打包通过（JDK 21）。
4. 构建验证：
   - control-plane build；
   - web build。

## 验收标准

1. 用户可先看 AI 规划，再决定执行，不会立即触发 sandbox 命令。
2. 前后端都能返回并展示一致的 planning 结构。
3. 对话时间线可回看 `prompt/plan`。
4. 测试与构建通过，文档索引和 handover 留痕完整。
