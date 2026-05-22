# 协议文档

## 作用

`docs/protocols/` 记录跨模块协议。这里的内容不是某一个模块的内部实现，而是 `control-plane`、`agent-dialog`、`web` 共同遵守的契约。

自 2026-05-22 起，本目录定位为迁移前的存量协议入口。新的稳定能力事实和协议优先沉淀到 `openspec/specs/<capability>/spec.md`；当某个协议发生变更时，优先把对应当前事实迁入 `openspec/specs/`，再更新本索引。

## 当前协议

| 协议 | 文档 | 影响模块 |
|---|---|---|
| AgentEvent | 已迁移到 `../../openspec/specs/agent-event/spec.md`，旧入口见 `agent-event.md` | `agent-dialog`, `web`（含 `mode-change`、approval 决策联动） |
| Session runtime | 已迁移到 `../../openspec/specs/session-runtime/spec.md`，旧入口见 `session-runtime.md` | `control-plane`, `agent-dialog`, `web`（含 `/mode`、`/model` 直连契约） |
| Provider Capability | 已迁移到 `../../openspec/specs/provider-capability/spec.md`，旧入口见 `provider-capability.md` | `agent-dialog`, `web`（provider 状态、模型目录和运行期能力） |
| Upload Attachment | 已迁移到 `../../openspec/specs/upload-attachment/spec.md`，旧入口见 `upload-attachment.md` | `agent-dialog`, `web`（session 级上传、`UploadedFile` 和 provider 路径引用） |
| Workspace Observability | `workspace-observability.md` | `agent-dialog`, `web`（git status、changed files 和 `file_changed` 事件） |
| Workspace File Preview | `workspace-file-preview.md` | `agent-dialog`, `web`（workspace 文件类型识别、preview/raw API 和只读预览） |
| Session Metadata | `session-metadata.md` | `control-plane`, `agent-dialog`, `web`（项目级 session index、最近会话、标题、收藏、归档和 transcript 恢复） |
| Process Queue | `process-queue.md` | `agent-dialog`, `web`（session 内 queue 状态、queued message 取消和 active run timeout） |
| Workspace File Preview | `workspace-file-preview.md` | `agent-dialog`, `web`（preview/raw 文件预览、PDF/图片内嵌、表格摘要和二进制降级） |
| Workspace Version Control | `workspace-version-control.md` | `control-plane`, `agent-dialog`, `web`（remote 配置、Git ensure/status/diff/log 和 AI Git 任务边界） |
| Workspace Terminal | `workspace-terminal.md` | `agent-dialog`, `web`（底部终端、放大 terminal tab、PTY/WebSocket 和生命周期） |
| Skill Center | `skill-center.md` | `control-plane`, `agent-dialog`, `web`（Skill catalog、安装、`.skills/index.yml` 和 runtime config 同步） |
| 项目预览指导 | `workspace-preview.md` | `agent-dialog`, `web`（`vibe-work-workspace-preview` Skill、Run Profile、预览设置页和运行状态） |
| 本机内网访问 | `local-intranet.md` | `agent-dialog`, `web`, `vibe-work-cli`（Skill gating、allowlist、WebSocket relay 和本机 CLI） |

## 维护规则

- 协议字段变化时，同步更新生产端、消费端、测试，并优先更新 `openspec/specs/<capability>/spec.md`。
- 当前事实以源码类型和测试为准，历史 spec/plan 只作为背景。
- 不在协议文档中记录真实密钥、Token 或私有凭证值。
