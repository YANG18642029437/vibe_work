# 项目对话 SSE 实时流完成总结

日期：2026-04-29

## 目标

把项目对话链路从“busy 期间轮询刷新”为主，升级为“后端 SSE 推送 + 前端 EventSource 订阅”为主，让项目内对话更接近 Coze 式连续事件流。

## 完成内容

1. Java conversation 数据层新增增量查询能力：
   - `TaskConversationMapper.selectAfterIdByTaskId(taskId, afterId, limit)`
   - `TaskConversationService.listAfterId(taskId, afterId, limit)`
2. Java control-plane 新增 SSE 接口：
   - `GET /tasks/{id}/conversations/stream`
   - 支持 `afterId` 游标续传
   - 支持 `conversation` / `heartbeat` / `ready` 事件
3. 对话消息响应新增 `id` 字段（数据库自增主键），用于前端 cursor。
4. Web 新增 SSE 订阅 API：
   - `subscribeTaskConversations(taskId, options)`
5. `useWorkbenchPage` 改造为：
   - 选中 task 后优先建立 EventSource 订阅并实时合并消息
   - 自动维护 cursor 与去重
   - SSE 出错或不可用时，busy 期间回退旧轮询策略
6. Java 单测补充：
   - `conversations` 响应包含 `id` 字段（`conversationsResponseContainsConversationIdCursorField`）

## 验证记录

已通过：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

## 当前边界与后续

1. 本阶段实现的是“conversation 事件实时推送”，不是 runtime stdout/stderr 逐行流式回传。
2. 当前 SSE 为长连接分段续连模型（`maxDurationMs` 到期后重连），满足 MVP；后续可补 Spring MVC integration test 与重连退避策略。
3. 下一阶段建议：
   - runtime-agent 执行输出改造成更细粒度事件流（而非只在命令结束后产出 summary）
   - pi-agent runtime/session/tool/resource 继续向 `pi-mono` 概念对齐
   - 部署链路从占位记录推进到真实外部部署回执
