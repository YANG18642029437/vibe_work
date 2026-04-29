# 项目对话事件流展示完成总结

日期：2026-04-29

## 目标

把项目工作台里的 task conversation 从原始 `role/kind/content` 平铺展示，升级为更接近 Coze 项目工作台的结构化对话事件流。用户主路径继续围绕“项目内自然语言对话 -> Agent 规划 -> runtime 执行 -> 输出/验证回显”，任务中心只保留后台流水属性。

## 完成内容

1. 新增前端事件类型：
   - `user_message`
   - `assistant_thought`
   - `file_read_event`
   - `planning_result`
   - `code_reference`
   - `command_suggestion`
   - `runtime_command`
   - `runtime_output`
   - `test_result`
   - `deployment_event`
2. 新增 `apps/web/src/lib/workbench/conversation-events.ts`：
   - `prompt -> user_message`
   - `plan -> planning_result`
   - `command -> runtime_command`
   - `result -> runtime_output`
   - 测试相关 result 自动识别为 `test_result`
   - 支持解析 `strategy=... | command=...` metadata。
3. 新增 `apps/web/src/components/workbench/conversation-event-card.tsx`：
   - 使用 lucide 图标和 shadcn `Badge` 展示事件语义。
   - 展示事件类型、中文标题、说明、metadata、原始内容和时间。
4. 改造 `ProjectConversationPanel`：
   - 对话面板改为渲染结构化事件卡片。
   - 空状态提示从普通消息改为对话事件流提示。
5. 补齐前端测试断言：
   - task AI 执行链路展示 `planning_result`、`runtime_command`、`runtime_output`。
   - 项目级 AI 对话链路展示 `user_message`、`runtime_output`。

## 验证记录

已通过：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
curl -fsS http://127.0.0.1:8337/healthz
curl -fsS http://localhost:5173/api/projects
```

说明：本阶段不改 Java API、数据库和 sandbox 执行链路，因此不新增 Docker/K8s smoke。Java test/build 作为控制面回归验证。

## 后续建议

1. 下一阶段应让 Java control-plane/pi-agent 逐步生产更丰富的事件类型，例如 `assistant_thought`、`file_read_event`、`code_reference`、`deployment_event`。
2. 需要新增 SSE 或轮询事件接口，让对话事件在执行过程中持续追加，而不是等 task 完成后一次性刷新。
3. 右侧预览/部署/终端面板应按事件类型联动切换，例如 `deployment_event` 自动切到部署 tab，`runtime_output` 自动切到输出 tab。
