# vibe_work — AGENTS.md

## 上下文链

- 所属分类：`/Users/yangyongxiang/Desktop/code/my_workspace`
- 父级规则路径：`/Users/yangyongxiang/Desktop/code/my_workspace/AGENTS.md`
- 同级项目清单：`answift`、`app_center`、`data_board`、`skill_factory`、`skills_hub`
- 关联参考目录：
  - `/Users/yangyongxiang/Desktop/code/github/LinkWork`
  - `/tmp/gastown-analysis`

## 项目定位

`vibe_work` 是用于实现和验证“Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 Agent Dialog + Codex/Claude coding agent”的本地实验项目。

第一阶段目标是构建一个 OpenSandbox 原生 sandbox MVP：Java control-plane 通过 OpenSandbox 官方 JVM SDK 创建、查询、续期、删除 sandbox，并解析 `agent-dialog` endpoint；容器内运行 `agent-dialog`，负责与 Codex/Claude 通信并输出统一事件流。

## 助手工作规则

- 修改代码前先查看本文档、`README.md`、`docs/INDEX.md`、`docs/MODULES.md`，并按任务类型查看 `docs/openspec/specs/`、`docs/modules/`、`docs/runbooks/` 或历史 `docs/superpowers/INDEX.md`。
- 实现前必须先完成设计文档和实施计划。新需求、新协议和较大改造统一写入 `docs/openspec/changes/<change-id>/`，避免边写边扩散范围。
- 浏览器页面验证统一使用 Chrome 插件（`$chrome:Chrome`，路径 `/Users/yangyongxiang/.codex/plugins/cache/openai-bundled/chrome/0.1.7/skills/chrome/SKILL.md`）；默认不得使用 in-app browser 替代。
- 使用 Chrome 插件查看或验证页面时，默认不得关闭用户的 Google Chrome、用户已有标签页或为验收打开的现场标签页；除非用户明确要求清理，否则只释放控制权并保留页面现场，方便用户继续查看。
- Zadig 操作规范采用 API-first：涉及 Zadig 项目、工作流、构建、部署、环境、服务、变量、触发、查询和配置变更时，先确认 Zadig 官方 API/OpenAPI 是否覆盖；凡 API 能完成的操作必须通过 API 执行，认证信息只通过环境变量或本地安全配置读取，禁止把 token 写入仓库或输出日志；只有 API 不覆盖、API 调用失败且需要人工判定，或用户明确要求查看界面时，才使用 Zadig UI，并在输出中说明原因。
- 项目内新增长期文档时，应在 `README.md`、`docs/INDEX.md` 或相关上级索引中登记。
- 当文档与代码不一致时，以当前代码为准，并同步修正文档；历史 spec/plan 仅作为背景，不覆盖当前源码事实。
- 自 2026-05-22 起，`docs/superpowers/specs/` 和 `docs/superpowers/plans/` 冻结为历史区，不再新增普通设计文档和实施计划；新变更进入 `docs/openspec/changes/`。
- 跨模块协议和稳定能力事实逐步沉淀到 `docs/openspec/specs/`；迁移完成前，`docs/protocols/` 作为存量协议入口保留。
- 当需要创建、整理或维护 AI 友好的项目/模块文档时，先读取并使用 `skills/ai-project-docs/SKILL.md`；该 skill 规定了 `docs/modules/<module-id>/` 模块文档包、`docs/.ai/module-index.yaml` 机器索引和任务历史文档的写法。
- 优先保持 MVP 小而闭环，不提前引入复杂认证、多租户、前端大屏或完整工作流平台。
- 参考 LinkWork、Gas Town、Coze Runtime 的概念时，应转化为本项目可验证的最小实现，不直接照搬复杂架构。
- 调用 OpenSandbox 必须使用官方 Java/Kotlin SDK；禁止在 control-plane 中为 OpenSandbox 生命周期、文件、命令、端口解析等能力手写 HTTP 调用或重新引入自研 K8s/Pod 适配。Web 运行期消息、控制命令和 SSE 直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API；control-plane 只负责创建 session、下发受限浏览器凭证和管理 sandbox 生命周期。

## 输出规则

- 项目文档、说明和计划使用中文。
- 代码、API 路径、配置键名、命令、专有名词可以保留英文。
- 涉及密钥、Token、API key 时禁止硬编码进仓库，优先使用环境变量或 Kubernetes Secret。

## 代码注释规则

- 新增或修改代码时应补充必要注释，但禁止添加无意义注释、重复代码字面含义的注释或流水账式说明。
- 注释应简单干练，说明业务意图、边界条件、兼容原因、外部约束或不易从代码直接看出的设计取舍。
- 实体类、配置类、配置属性类必须添加类级注释；实体类字段必须添加简洁字段注释。
- 配置类字段注释优先覆盖有业务语义、外部配置映射、默认值约束或兼容行为的字段。
- 公共 API、跨模块契约、运行时模式、持久化字段和安全相关逻辑应添加必要注释，避免后续 AI 或开发者误改。
- 禁止用注释掩盖复杂实现；如果注释需要解释大量控制流，应优先考虑拆分方法、调整命名或补充测试。

## 目录约定

- `docs/openspec/`：新增 OpenSpec 文档治理入口，`changes/` 记录单次变更过程，`specs/` 记录稳定能力事实和跨模块协议。
- `docs/superpowers/`：历史设计与实施计划归档区，`INDEX.md` 负责按能力索引旧 spec/plan。
- `docs/superpowers/specs/`：历史设计文档，冻结为只读背景。
- `docs/superpowers/plans/`：历史实施计划，冻结为只读背景。
- `docs/protocols/`：迁移前的存量协议入口，后续逐步迁入 `docs/openspec/specs/`。
- `docs/runbooks/`：运行、smoke 验收和排查入口，暂时保留独立目录。
- `docs/research/`：外部产品、竞品和参考系统的体验总结与调研记录。
- `skills/ai-project-docs/`：项目内 AI 文档维护 skill，用于生成和维护模块文档包、任务历史和机器可读索引。
- 后续计划新增：
  - `apps/control-plane/`：Java 后台控制面。
  - `apps/agent-dialog/`：容器内 Agent Dialog 服务，用于和 Codex、Claude 通信。
  - `deploy/local-fake/`：fake 本地调试配置、启动脚本和 smoke 脚本。
  - `deploy/local-k8s/`：本地 K8s/OpenSandbox 配置、manifest、部署脚本和 smoke 脚本。
  - `deploy/server01-k8s/`：server01/test Kubernetes 部署配置、manifest 和部署脚本。
  - `deploy/opensandbox/`：OpenSandbox 本地和容器运行配置。

## 目录记录

- `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
  - `docs`
