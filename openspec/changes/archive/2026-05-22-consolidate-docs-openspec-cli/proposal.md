## Why

当前项目把 OpenSpec 文档放在 `docs/openspec/` 下，但 OpenSpec CLI 默认只识别仓库根目录 `openspec/`。这导致 `openspec list`、`openspec validate` 和后续 archive/apply 工作流无法真正管理这些规格。

同时 `docs/modules/*/FLOWS.md` 已与 OpenSpec spec 的流程细节重复，存量协议仍有一部分停留在 `docs/protocols/`，需要继续收敛。

## What Changes

- **BREAKING**：OpenSpec 当前事实入口从 `docs/openspec/` 迁移到仓库根目录 `openspec/`，以匹配 OpenSpec CLI 默认约定。
- 保留 `docs/modules/<module-id>/README.md` 作为模块代码入口导航，不再维护模块级 `FLOWS.md`。
- 将 `provider-capability` 和 `upload-attachment` 从 `docs/protocols/` 迁入 OpenSpec spec。
- 将旧协议文件收敛为迁移说明和跳转入口。
- 更新 README、文档索引、模块导航和 `ai-project-docs` skill，明确后续必须使用 OpenSpec CLI 管理 specs/changes。

## Capabilities

### New Capabilities

- `agent-event`: 描述 `agent-dialog` 到 Web 的统一事件 envelope、事件类型、payload、replay 和 transcript 边界。
- `session-runtime`: 描述 Web、control-plane 和 sandbox `agent-dialog` 的 runtime 引导、直连 API、权限模式、模型切换和 transcript 分页。
- `provider-capability`: 描述 `GET /v1/providers` 的 provider 状态、模型目录、capability 和安全边界。
- `upload-attachment`: 描述 session 级附件上传、`UploadedFile`、消息附件引用、provider 路径摘要和上传安全边界。

### Modified Capabilities

无。当前仓库根目录 `openspec/specs/` 为空，本次是初次导入稳定能力规格。

## Impact

- 文档目录：`openspec/`、`docs/protocols/`、`docs/modules/`、`docs/.ai/`、`docs/INDEX.md`。
- 项目 skill：`skills/ai-project-docs/SKILL.md`。
- 工具链：新增 OpenSpec CLI 初始化产物 `.codex/skills/openspec-*` 和 `openspec/config.yaml`。
- 源码行为：无变更。
