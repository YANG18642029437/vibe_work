# Java control-plane 富对话事件产出完成总结

日期：2026-04-29

## 背景

项目工作台已经从任务式页面调整为项目内连续对话事件流，但 Java control-plane 的 AI 规划链路仍主要写入旧的 `prompt/plan/command/result` 消息。为了让 Coze 式对话编程体验更真实，后端需要在规划阶段主动产出语义化事件，前端则直接按事件 kind 渲染。

## 完成内容

1. Java control-plane 在以下入口统一写入富规划事件：
   - `POST /projects/{id}/ai-chat`
   - `POST /tasks/{id}/ai-run`
   - `POST /tasks/{id}/ai-plan`
2. 新增 `appendPlanningConversationEvents(...)`，写入顺序为：
   - `user/prompt`
   - `assistant/assistant_thought`
   - `assistant/planning_result`
   - `assistant/command_suggestion`
   - `assistant/code_reference`（当 command 中保守识别到 `index.html`、`README.md` 或 `package.json`）
3. 前端 `TaskConversationMessage.kind` 已扩展语义化事件类型。
4. 前端事件映射层优先识别后端直接返回的语义化 kind，同时保留旧 `prompt/plan/command/result` 兼容。
5. 前端 metadata 解析扩展为对所有 key-value 内容尝试解析，支持 `assistant_thought`、`planning_result`、`code_reference` 等事件卡片显示结构化字段。

## 影响范围

- 不改变数据库结构。
- 不改变 `ai-plan`、`ai-run`、`ai-chat` 返回体结构。
- 不让 Java 直接持有 provider key；planning 仍通过 `AiPlanningSupport` / `pi-agent` 链路获得。
- 旧 conversation 记录仍可被前端映射为对话事件。

## 提交记录

- commit：`25a4300`（`feat: emit rich planning conversation events`）
- 分支：`codex/coze-mvp-foundation`

## 验证记录

已完成的最小回归：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

结果：

- `App.test.tsx`：5 tests passed。
- `control-plane-java`：6 tests passed，Maven reactor build success。

已完成的完整回归：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

结果：

- `web test`：2 test files passed，13 tests passed。
- `web build`：TypeScript + Vite build success。
- `control-plane-java test`：6 tests passed，Maven reactor build success。
- `control-plane-java build`：Maven package success。
- `git diff --check`：exit code 0。

## 下一步建议

1. 让 `apps/pi-agent` 返回 structured references，替代 Java 当前的保守 command 文本识别。
2. 增加 `file_read_event`，由后续文件上下文读取工具链真实产出。
3. 后续接入 streaming 后，把这些事件从一次性 conversation list 演进为实时事件流。
