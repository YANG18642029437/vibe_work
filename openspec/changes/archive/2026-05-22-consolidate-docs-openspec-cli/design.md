## Context

OpenSpec CLI 默认读取仓库根目录 `openspec/`，当前已通过 `openspec init --tools codex --force .` 初始化该目录和 Codex OpenSpec skills。旧 `docs/openspec/` 是手工目录，CLI 不会识别，导致 `openspec list` 和 `openspec validate` 不能管理现有规格。

当前文档收敛方向已经明确：OpenSpec 负责稳定能力规格和变更过程；`docs/modules` 只保留模块代码入口导航；`docs/runbooks` 保留运行、smoke 和排障；`docs/superpowers` 作为历史背景。

## Goals / Non-Goals

**Goals:**

- 让 OpenSpec CLI 可以识别、验证和归档当前文档治理变更。
- 将稳定能力规格放到根目录 `openspec/specs/`。
- 删除与 OpenSpec spec 重复的模块级 `FLOWS.md`。
- 更新项目索引、模块导航和 `ai-project-docs` skill，使后续文档维护默认使用 OpenSpec CLI。

**Non-Goals:**

- 不修改运行时代码。
- 不改变任何 API、事件、payload 或上传限制。
- 不把 `docs/runbooks/` 合并进 OpenSpec。

## Decisions

1. 使用根目录 `openspec/` 作为唯一 OpenSpec CLI 工作区。
   - 原因：OpenSpec CLI 默认约定就是根目录 `openspec/`，继续使用 `docs/openspec/` 会让工具不可用。
   - 取舍：文档不再全部位于 `docs/` 下，但换来 CLI 原生 validate/archive/apply 流程。

2. 使用 OpenSpec schema 要求的 Requirement / Scenario 格式。
   - 原因：`openspec validate --strict` 要求 `## ADDED Requirements`、`### Requirement:` 和 `#### Scenario:`。
   - 取舍：标题关键字使用英文以满足工具；正文、场景说明和项目约束继续使用中文。

3. `docs/modules` 不再维护 `FLOWS.md`。
   - 原因：核心流程已经进入 OpenSpec spec，保留 `FLOWS.md` 会形成重复事实。
   - 取舍：模块 README 保留代码入口、命令、边界和相关 spec 链接。

4. 保留 `docs/protocols/` 作为未迁移协议和旧入口导航。
   - 原因：存量协议还没有全部迁完，直接删除会破坏历史引用。
   - 取舍：已迁移协议文件只保留跳转说明。

## Risks / Trade-offs

- [Risk] 旧文档仍引用 `docs/openspec/`。→ 通过 `rg` 扫描当前事实文档并批量替换为 `openspec/`，历史归档按需保留。
- [Risk] OpenSpec 格式与中文文档习惯冲突。→ 保留英文结构关键字，正文使用中文。
- [Risk] 一次删除多个 `FLOWS.md` 可能丢失导航。→ 模块 README 增加相关 spec 链接，并由 OpenSpec spec 承接流程事实。

## Migration Plan

1. 初始化 OpenSpec CLI 根目录。
2. 创建 `consolidate-docs-openspec-cli` change。
3. 将现有稳定规格整理成 OpenSpec delta specs。
4. 运行 `openspec validate --all --strict --no-interactive`。
5. 归档 change，生成根目录稳定 specs。
6. 删除旧 `docs/openspec/`，更新所有当前事实引用。
