# vibe_work — AGENTS.md

## 上下文链

- 所属分类：`/Users/yangyongxiang/Desktop/code/my_workspace`
- 父级规则路径：`/Users/yangyongxiang/Desktop/code/my_workspace/AGENTS.md`
- 同级项目清单：`answift`、`app_center`、`data_board`、`skill_factory`、`skills_hub`
- 关联参考目录：
  - `/Users/yangyongxiang/Desktop/code/github/LinkWork`
  - `/tmp/gastown-analysis`

## 项目定位

`vibe_work` 是用于实现和验证“云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的本地实验项目。

第一阶段目标是构建一个 K8s 原生 sandbox MVP：控制面创建 Pod，Pod 内运行 runtime-agent，控制面通过 HTTP 调用 runtime-agent 完成文件操作、命令执行、日志读取和 sandbox 销毁。

## 助手工作规则

- 修改代码前先查看本文档、`README.md` 和 `docs/superpowers/specs/` 下的设计文档。
- 实现前必须先完成设计文档和实施计划，避免边写边扩散范围。
- 项目内新增长期文档时，应在 `README.md` 或相关上级索引中登记。
- 优先保持 MVP 小而闭环，不提前引入复杂认证、多租户、前端大屏或完整工作流平台。
- 参考 LinkWork、Gas Town、Coze Runtime 的概念时，应转化为本项目可验证的最小实现，不直接照搬复杂架构。

## 输出规则

- 项目文档、说明和计划使用中文。
- 代码、API 路径、配置键名、命令、专有名词可以保留英文。
- 涉及密钥、Token、API key 时禁止硬编码进仓库，优先使用环境变量或 Kubernetes Secret。

## 目录约定

- `docs/superpowers/specs/`：设计文档。
- `docs/research/`：外部产品、竞品和参考系统的体验总结与调研记录。
- `docs/handover/`：可中断接手文档，记录当前进度、阻塞点、下一步操作命令。
- `apps/control-plane/`：TypeScript/Node 控制面。
- `apps/runtime-agent/`：Go runtime-agent。
- `deploy/k8s/`：K8s 清单或模板。
- `examples/`：端到端演示脚本和样例任务。

## 目录记录

- `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
  - `apps`
  - `deploy`
  - `docs`
  - `examples`
