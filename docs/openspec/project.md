# vibe_work OpenSpec Project

## Project

`vibe_work` 是用于验证 Coze Code 风格用户工作台、Java control-plane、OpenSandbox 容器执行层、容器内 Agent Dialog 和 Codex/Claude coding agent 的本地实验项目。

## Current Fact Sources

- 源码、构建文件和测试结果是最终事实。
- `README.md`、`docs/INDEX.md`、`docs/MODULES.md` 和 `docs/modules/*` 记录当前项目形态与模块边界。
- `docs/openspec/specs/*` 逐步承接当前能力事实和跨模块协议。
- `docs/runbooks/*` 继续记录本地运行、smoke 验收和排查步骤。

## Historical Sources

- `docs/superpowers/specs/*` 和 `docs/superpowers/plans/*` 是历史设计和历史实施背景。
- `docs/protocols/*` 是迁移前的跨模块协议存量入口，后续按能力迁入 `docs/openspec/specs/*`。
- `docs/summaries/*` 和 `docs/handover/*` 用于解释历史任务原因，不作为当前实现事实。

## Documentation Policy

- 新需求、新协议、新较大改造必须先进入 `docs/openspec/changes/<change-id>/`。
- 变更完成后，稳定事实沉淀到 `docs/openspec/specs/<capability>/spec.md`、相关模块文档和必要 runbook。
- 不在 OpenSpec 文档中记录真实密钥、Token、API key 或私有凭证值。

