# Task History

## 当前任务索引

| Date | Task | Summary | Related Files | Validation |
|---|---|---|---|---|
| 2026-05-07 | fake provider runtime | 建立 agent-dialog fake provider、session、SSE 最小闭环 | `apps/agent-dialog/` | `docs/summaries/2026-05-07-task-1-agent-dialog-fake-provider-summary.md` |
| 2026-05-08 | yepanywhere hard cut | 对齐事件命名、process state、browser takeover、runtime defaults | `apps/agent-dialog/` | `docs/summaries/2026-05-08-yepanywhere-hard-cut-phase-f-summary.md` |
| 2026-05-09 | message block backfill | 补齐 thinking、tool、status、queue 等消息块数据链路 | `apps/agent-dialog/`, `apps/web/` | `docs/superpowers/specs/2026-05-09-agent-dialog-web-yepanywhere-message-block-backfill-design.md` |
| 2026-05-11 | yepanywhere capability roadmap | 对照 yepanywhere dependency graph，拆分 provider catalog、附件、workspace 观测、session 元数据和进程治理 5 个后续方向 | `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md` | `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md` |
| 2026-05-11 | provider catalog implementation | 增加 `/v1/providers`、Web catalog client/hook 和 capability 控件消费 | `apps/agent-dialog/`, `apps/web/`, `docs/protocols/provider-capability.md` | `pnpm --dir apps/agent-dialog test -- provider-routes`; `pnpm --dir apps/web test -- project-management-page` |
| 2026-05-13 | workspace terminal implementation | 增加 terminal session、PTY/WebSocket 管理和 workspace terminal 协议 | `apps/agent-dialog/src/terminal/`, `apps/agent-dialog/src/routes/session-routes.ts`, `docs/protocols/workspace-terminal.md` | 未运行 |
| 2026-05-15 | provider integration guide | 保存 Codex/Claude provider 接入能力清单、实现步骤和后续 provider 扩展规则 | `docs/modules/agent-dialog/PROVIDER-INTEGRATION.md` | 文档路径和索引校验 |

## 维护规则

- 改 provider adapter、AgentEvent、session restore、transcript、approval、workspace 文件 API 时，在此登记任务。
- 影响 Web reducer 的事件变化必须同步 `docs/openspec/specs/agent-event/spec.md`。
- 当前事实以 `apps/agent-dialog/src/` 和 tests 为准。
