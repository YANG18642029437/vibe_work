# 2026-05-08 yepanywhere 语义硬切 F 关卡总结

## 本阶段目标

完成 A-E 硬切后的收口工作，补齐可重复执行的端到端回归脚本、统一验收步骤与问题排查清单，并清理活跃文档中的旧协议示例。

## 完成内容

1. 新增端到端 smoke 脚本：
   - `examples/smoke-session-runtime.sh`
   - 覆盖链路：创建项目 -> 创建/恢复 session -> browser A 建连 -> 发消息 -> 断线重连（`Last-Event-ID`）-> browser B 接管 -> 接管后继续发消息。
2. README 增补了 session runtime smoke 章节，给出直接可执行命令与可选参数。
3. 清理旧协议示例：
   - `docs/handover/2026-05-07-task-6-provider-real-chain-handover.md` 的消息请求格式从旧 `text` 改为新 `input + client`。
   - 同文档与 `docs/summaries/2026-05-07-task-6-provider-real-chain-summary.md` 的事件名统一改为 dot-style（`assistant.delta`、`assistant.message`、`turn.completed`）。
4. 新增 F 关卡交接文档：
   - `docs/handover/2026-05-08-yepanywhere-hard-cut-phase-f-handover.md`
   - 包含最终验收步骤与“重连中/failed”等高频问题排查。
5. 修复 Web 重连状态展示：
   - `apps/web/src/lib/agent-events/event-reducer.ts` 在收到 live 事件后自动恢复 `connectionState=connected`；
   - 避免 SSE 一次 `onerror` 后界面长时间停留“重连中”。

## 结果

硬切计划 F 关卡的四个目标已落地：

- F1 文档收口（spec/plan/handover/summary）
- F2 端到端 smoke 脚本
- F3 活跃文档旧协议清理
- F4 最终验收与排查清单

下一步可进入 preview/runtime 能力与 workspace 持久化恢复实现。
