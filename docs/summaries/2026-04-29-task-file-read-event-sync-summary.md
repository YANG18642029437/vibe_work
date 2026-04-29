# Task 文件读取事件同步完成总结

日期：2026-04-29

## 背景

项目工作台已具备 `file_read_event` 事件类型与 UI 卡片，但此前后端并未在文件读取链路真实产出该事件，用户在文件树打开文件后无法稳定看到“读取文件”对话事件。

## 完成内容

1. Java control-plane 在 `GET /tasks/{id}/files/read` 成功路径新增对话事件写入：
   - `role=assistant`
   - `kind=file_read_event`
   - `content=path=<path> | source=workspace.file_open`
2. 新增 Java 单测 `readTaskFileAppendsFileReadConversationEvent`，覆盖 `files/read` 读取成功后事件写入行为。
3. Web `useWorkbenchPage#openWorkspaceFile` 在文件读取成功后新增 conversation 刷新，让 `file_read_event` 即时出现在左侧对话流。
4. 保持原有 API 返回结构与数据库结构不变。

## 影响范围

- 不改表结构，不改 API schema。
- 不影响 `files/list`、`preview`、`deploy` 现有能力。
- 文件读取失败路径不写 `file_read_event`，保持原错误行为。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

结果：

- `control-plane-java test`：7 tests passed。
- `web App.test.tsx`：5 tests passed。
- `web test`：13 tests passed。
- `web build`：TypeScript + Vite build success。
- `control-plane-java build`：Maven package success。
- `git diff --check`：exit code 0。

## 结论

`file_read_event` 已从“前端类型支持”升级为“后端真实产出 + 前端即时回显”。项目对话流在用户打开文件时可同步反映文件读取动作，更贴近 Coze 式对话编程体验。

## 提交记录

- commit：`ec29c94`（`feat: sync file read conversation events`）
- 分支：`codex/coze-mvp-foundation`
