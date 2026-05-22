# openspec — AGENTS.md

## 作用

`openspec/` 是 OpenSpec CLI 认可的文档治理入口。新需求、新协议和较大改造必须使用 OpenSpec change 管理；稳定能力事实必须沉淀到 `openspec/specs/<capability>/spec.md`。

## 工作规则

- 使用 `openspec new change <change-id>` 创建变更。
- `change-id` 使用英文 kebab-case，表达意图，例如 `add-workspace-search`。
- OpenSpec 文档默认使用中文；API 路径、字段名、配置键、命令、类型名和专有名词可以保留英文。
- Spec 文件必须满足 OpenSpec CLI 格式：
  - `## ADDED Requirements` / `## MODIFIED Requirements`
  - `### Requirement: <中文名称>`
  - `#### Scenario: <中文场景>`
  - Scenario 使用 `**WHEN**` / `**THEN**`。
- 稳定 spec 不只能写 Requirements，还必须补充 AI 可执行事实段，例如 `## 当前事实来源`、`## API`、`## Payload`、`## 修改规则`、`## 相关测试`。
- 完成变更后运行 `openspec validate --all --strict --no-interactive`。
- 变更完成并沉淀后使用 `openspec archive <change-id> --yes`。

## 分工

- `openspec/specs/`：稳定能力事实、核心流程、API、事件、状态和验收场景。
- `openspec/changes/`：单次需求、协议变化或较大改造的过程文档。
- `docs/modules/`：模块职责、代码入口、命令、边界和相关 spec 导航。
- `docs/runbooks/`：本地运行、smoke 验收和排查步骤。
- `docs/superpowers/`：历史设计和历史计划索引。
