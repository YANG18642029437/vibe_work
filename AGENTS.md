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

- 修改代码前先查看本文档、`README.md` 和 `docs/superpowers/specs/` 下的设计文档。
- 实现前必须先完成设计文档和实施计划，避免边写边扩散范围。
- 项目内新增长期文档时，应在 `README.md` 或相关上级索引中登记。
- 当文档与代码不一致时，以当前代码为准，并同步修正文档；历史 spec/plan 仅作为背景，不覆盖当前源码事实。
- 当需要创建、整理或维护 AI 友好的项目/模块文档时，先读取并使用 `skills/ai-project-docs/SKILL.md`；该 skill 规定了 `docs/modules/<module-id>/` 模块文档包、`docs/.ai/module-index.yaml` 机器索引和任务历史文档的写法。
- 优先保持 MVP 小而闭环，不提前引入复杂认证、多租户、前端大屏或完整工作流平台。
- 参考 LinkWork、Gas Town、Coze Runtime 的概念时，应转化为本项目可验证的最小实现，不直接照搬复杂架构。
- 调用 OpenSandbox 必须使用官方 Java/Kotlin SDK；禁止在 control-plane 中为 OpenSandbox 生命周期、文件、命令、端口解析等能力手写 HTTP 调用或重新引入自研 K8s/Pod 适配。Web 运行期消息、控制命令和 SSE 直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API；control-plane 只负责创建 session、下发受限浏览器凭证和管理 sandbox 生命周期。

## 输出规则

- 项目文档、说明和计划使用中文。
- 代码、API 路径、配置键名、命令、专有名词可以保留英文。
- 涉及密钥、Token、API key 时禁止硬编码进仓库，优先使用环境变量或 Kubernetes Secret。

## 目录约定

- `docs/superpowers/specs/`：设计文档。
- `docs/research/`：外部产品、竞品和参考系统的体验总结与调研记录。
- `skills/ai-project-docs/`：项目内 AI 文档维护 skill，用于生成和维护模块文档包、任务历史和机器可读索引。
- 后续计划新增：
  - `apps/control-plane/`：Java 后台控制面。
  - `apps/agent-dialog/`：容器内 Agent Dialog 服务，用于和 Codex、Claude 通信。
  - `deploy/opensandbox/`：OpenSandbox 本地和容器运行配置。
  - `examples/`：端到端演示脚本和样例任务。

## 目录记录

- `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
  - `docs`
