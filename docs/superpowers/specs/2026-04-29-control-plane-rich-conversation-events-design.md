# Java control-plane 富对话事件产出设计文档

日期：2026-04-29

## 背景

前端已经能把对话消息渲染为结构化事件，并能让运行面板随事件联动。但当前 Java control-plane 实际写入的 `TaskConversation` 仍主要是：

```text
prompt
plan
command
result
```

这导致 `assistant_thought`、`command_suggestion`、`code_reference` 等事件主要依赖前端映射或暂时空缺。Coze 式对话编程体验需要后端在规划阶段主动产出更多语义化事件，让用户在对话里看到 Agent 的理解、计划命令和涉及文件。

## 目标

1. 在 Java control-plane 的 AI 规划链路中写入更丰富的对话事件：
   - `assistant_thought`
   - `planning_result`
   - `command_suggestion`
   - `code_reference`
2. 保持现有 API 响应结构兼容，不改变 `ai-plan`、`ai-run`、`ai-chat` 返回体。
3. 保持数据库结构不变，复用 `vw_task_conversations.kind VARCHAR(32)`。
4. 前端类型与映射层支持后端直接返回这些事件 kind。

## 非目标

1. 不新增数据库表或迁移。
2. 不接入 SSE/WebSocket。
3. 不让 Java 直接访问 provider key。
4. 不实现真实文件读取事件；`file_read_event` 后续应由文件读取/上下文工具链产生。

## Java 设计

### 事件写入位置

在 `ProjectTaskController` 的 AI 规划入口统一追加规划事件：

```text
POST /projects/{id}/ai-chat
POST /tasks/{id}/ai-run
POST /tasks/{id}/ai-plan
```

抽出私有方法：

```java
appendPlanningConversationEvents(taskId, prompt, planning)
```

写入顺序：

```text
user/prompt
assistant/assistant_thought
assistant/planning_result
assistant/command_suggestion
assistant/code_reference（如能从 command 推断文件）
```

### 内容格式

继续使用轻量 key-value 文本，保持前端 metadata 解析兼容：

```text
prompt=... | strategy=... | mode=...
strategy=... | command=...
command=...
path=index.html | source=planning.command
```

### 文件引用推断

第一阶段只做保守推断：

1. 命令中出现 `index.html` -> `path=index.html`
2. 命令中出现 `README.md` -> `path=README.md`
3. 命令中出现 `package.json` -> `path=package.json`

后续再由 pi-agent 返回 structured references，避免 Java 长期承担复杂 shell 解析。

## 前端设计

### 类型扩展

`TaskConversationMessage.kind` 从旧四类扩展为：

```ts
"prompt"
| "plan"
| "command"
| "result"
| "assistant_thought"
| "planning_result"
| "code_reference"
| "command_suggestion"
| "runtime_command"
| "runtime_output"
| "test_result"
| "deployment_event"
| "file_read_event"
```

### 映射调整

`toConversationEvent` 优先识别后端直接传入的语义化 kind：

```text
assistant_thought -> assistant_thought
planning_result -> planning_result
command_suggestion -> command_suggestion
code_reference -> code_reference
...
```

旧 kind 仍保持兼容：

```text
prompt -> user_message
plan -> planning_result
command -> runtime_command
result -> runtime_output/test_result/deployment_event
```

## 测试策略

1. Java 单元测试：
   - `projectAiChatRunCreatesTaskAndExecutesPlanningCommand` 验证新增事件写入。
   - `projectAiChatPlanDoesNotExecuteCommand` 验证 plan-only 同样写入规划事件，且不执行命令。
2. Web 测试：
   - mock conversation 中加入 `assistant_thought`、`command_suggestion`、`code_reference`。
   - 断言这些事件在项目对话区域可见。
3. 回归：
   - Web test/build
   - Java test/build
   - diff check

## 验收标准

1. Java control-plane 在 AI 规划阶段写入富事件。
2. 前端能直接渲染后端传入的富事件 kind。
3. 旧 `prompt/plan/command/result` 对话记录仍能正常展示。
4. 测试和构建通过。
