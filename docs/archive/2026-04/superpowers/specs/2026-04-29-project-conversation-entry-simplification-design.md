# 项目对话入口收敛与实时刷新设计文档

日期：2026-04-29

## 背景

用户反馈当前项目对话区暴露了过多并列操作按钮（`发送`、`AI 生成计划`、`AI 执行`、`运行任务`），界面偏“调试台”风格，不符合 Coze 式对话主路径；同时执行过程偏“请求后刷新”，缺少运行中的实时反馈。

## 目标

1. 将项目对话区收敛为单主入口：
   - 主动作只保留 `发送`。
   - 调试能力收纳到折叠区，不在主路径并列暴露。
2. 在请求执行期间持续刷新对话事件，改善实时感。

## 非目标

1. 本阶段不新增后端 SSE 协议。
2. 不改 Java control-plane API 契约。
3. 不改变 deployment 占位实现、sandbox TTL 策略和长期日志归档策略。

## 设计方案

### 1) 交互入口收敛

在 `ProjectConversationPanel` 中：

1. 主区域仅保留 `发送` 按钮。
2. `计划确认执行`仅在 `planPending=true` 时出现，避免常驻并列。
3. `AI 生成计划` 与 `运行任务`移入 `高级调试` 折叠区：
   - `仅生成计划`
   - `执行命令`
4. 保留 command 输入框，但仅在折叠区出现。

### 2) 主发送路径统一

`sendConversationMessage` 统一走项目级对话 API：

- `POST /projects/{id}/ai-chat`，`mode=run`

保证用户主路径为“项目内自然语言对话触发执行”。

### 3) 执行中实时刷新

在 `useWorkbenchPage` 中增加 busy 期间轮询：

1. 当 `busy=true` 且存在 `selectedTask` 时，每 1s 拉取一次 `GET /tasks/{id}/conversations`。
2. 实时更新对话事件流和运行面板联动状态。
3. 请求结束后自动停止轮询。

## 验证策略

```bash
pnpm --filter @vibe-work/web test -- App.test.tsx
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
git diff --check
```

## 验收标准

1. 主界面不再并列出现 `AI 生成计划/AI 执行/运行任务` 按钮。
2. `发送`可驱动项目级 ai-chat 执行。
3. 执行期间对话区能持续刷新事件。
4. 前端测试与构建通过。
