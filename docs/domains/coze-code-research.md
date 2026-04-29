# Coze Code 调研

## 调研结论

Coze Code / Coze Coding 的关键体验不是单次命令执行，而是一个连续工作台：项目入口、AI 对话、容器工作区、文件编辑、预览、部署和日志互相联动。`vibe_work` 的实现应持续把底层 sandbox 能力包装成用户可理解的项目和任务流程。

## 体验结构

- 首页强调创建项目和回到最近项目。
- 项目内主入口是自然语言对话，不要求用户先理解 sandbox 或命令。
- 工作区通常同时展示对话、文件、运行输出、预览和部署状态。
- AI 过程以事件形式回显：理解需求、生成计划、引用文件、执行命令、测试结果、部署结果。
- 容器 runtime 是支撑层，用户感知的是项目里的文件和结果。

## 对 `vibe_work` 的映射

- Coze 项目 -> `Project`。
- Coze 一次需求/任务 -> `Task`。
- Devbox/container -> K8s sandbox Pod + `runtime-agent`。
- AI coding agent -> `apps/pi-agent` + Java control-plane orchestration。
- 对话过程 -> task conversation events + SSE。
- 预览/部署 -> 当前 MVP 的 preview iframe 和 deployment placeholder/history/detail。

## 当前差距

- 真实部署链路仍是占位记录。
- runtime stdout/stderr 还不是逐行事件流。
- workspace 文件编辑和持久化仍在推进中。
- pi-agent 具备 headless 小闭环，但还不是完整 IDE/agent host 平台。

## 归档来源

- `docs/archive/2026-04/research/2026-04-28-coze-code-home-observation.md`
- `docs/archive/2026-04/research/2026-04-28-coze-code-implementation-logic.md`
- `docs/archive/2026-04/research/2026-04-28-coze-coding-workflow-summary.md`
- `docs/archive/2026-04/summaries/2026-04-29-coze-project-workspace-experience-summary.md`
