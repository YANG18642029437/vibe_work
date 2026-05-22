# Specs

`docs/openspec/specs/` 记录稳定能力事实和跨模块协议。它将逐步替代 `docs/protocols/` 成为协议事实入口。

## 迁移状态

当前仍保留 `docs/protocols/` 作为存量协议入口。后续改动某个能力时，优先在对应 `docs/openspec/specs/<capability>/spec.md` 中沉淀当前事实，再更新索引。

## 已迁移规格

| 能力 | Spec | 旧协议入口 |
|---|---|---|
| `agent-event` | `agent-event/spec.md` | `docs/protocols/agent-event.md` |
| `session-runtime` | `session-runtime/spec.md` | `docs/protocols/session-runtime.md` |

## 候选能力

- `provider-capability`
- `upload-attachment`
- `workspace-observability`
- `workspace-file-preview`
- `session-metadata`
- `process-queue`
- `workspace-version-control`
- `workspace-terminal`
- `skill-center`
- `workspace-preview`
- `local-intranet`
