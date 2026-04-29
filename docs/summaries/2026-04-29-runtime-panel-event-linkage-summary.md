# 项目对话事件驱动运行面板联动完成总结

日期：2026-04-29

## 目标

让项目对话事件流不仅“可见”，还能驱动右侧运行面板联动，减少用户在对话后手动切换 tab 查结果的步骤。

## 完成内容

1. 新增运行面板受控状态：
   - `RuntimePanelTab = "preview" | "deploy" | "output" | "logs"`
   - `runtimePanelTab` 状态上移到 `useWorkbenchPage`
   - `ProjectRuntimePanel` 改为受控组件（通过 props 接收/更新 tab）
2. 新增事件到 tab 的建议映射：
   - `conversation-events.ts` 新增 `suggestRuntimePanelTabByMessages(messages)`
   - 最新事件为 `runtime_output` / `test_result` / `runtime_command` 时建议切到 `output`
   - 最新事件为 `deployment_event` 时建议切到 `deploy`
3. 补充部署事件识别：
   - `result` 消息文本含 `deploy/deployment/publish/release/发布/上线` 关键词时映射为 `deployment_event`
4. 执行流程联动强化：
   - 预览操作切 `preview`
   - 部署操作切 `deploy`
   - 任务执行或 AI 执行完成后切 `output`
   - 对话刷新后按最新事件二次校正 tab
5. 新增前端测试断言：
   - AI 执行后 `输出` tab 自动选中
   - 项目对话中出现部署事件后 `部署` tab 自动选中

## 验证记录

已通过：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

Java 测试说明：

- 在沙箱内首次执行 `pnpm run test:control-plane-java` 失败（`Operation not permitted`，涉及本地端口绑定与 JVM attach）。
- 以提权方式重跑后通过：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

## 后续建议

1. 在 Java control-plane / pi-agent 中逐步产出更语义化的对话事件（`assistant_thought`、`file_read_event`、`code_reference`），减少纯关键词识别策略。
2. 增加流式事件通道（SSE 或轮询增量）让右侧面板在执行过程中持续联动，而不是依赖任务完成后刷新。
