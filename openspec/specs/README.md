# 规格索引

`openspec/specs/` 记录稳定能力事实、核心流程和跨模块协议，是 OpenSpec CLI 管理的当前事实入口。

## 当前规格

| 能力 | Spec | 旧协议入口 |
|---|---|---|
| `agent-event` | `agent-event/spec.md` | `docs/protocols/agent-event.md` |
| `provider-capability` | `provider-capability/spec.md` | `docs/protocols/provider-capability.md` |
| `session-runtime` | `session-runtime/spec.md` | `docs/protocols/session-runtime.md` |
| `upload-attachment` | `upload-attachment/spec.md` | `docs/protocols/upload-attachment.md` |

## 候选迁移能力

- `workspace-observability`
- `workspace-file-preview`
- `session-metadata`
- `process-queue`
- `workspace-version-control`
- `workspace-terminal`
- `skill-center`
- `workspace-preview`
- `local-intranet`

## 校验

```bash
openspec validate --specs --strict --no-interactive
```
