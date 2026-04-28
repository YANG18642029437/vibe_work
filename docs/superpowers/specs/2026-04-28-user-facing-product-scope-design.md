# 用户交互前后端产品范围设计

日期：2026-04-28

## 背景

用户明确补充：`vibe_work` 不能只做 Runtime Agent、control-plane API 或 K8s Sandbox 执行层，还必须做“和用户交互的前后端项目”。最终目标仍是 Coze Code / Coze Coding 风格的可用效果，用户只做最终验收。

因此本设计把产品范围从底层执行链路扩展为完整用户工作流：用户通过页面创建项目、输入需求、查看任务、触发或观察执行、读取文件和日志，并进入预览或部署。

## 目标

1. 把“用户交互前后端项目”写入长期项目规则、路线图和主监督 Agent prompt。
2. 明确后续阶段必须覆盖前端页面、后端 API、sandbox 执行层和验证路径。
3. 让下一个最小可验证阶段优先进入 `apps/web` 前端工作台，而不是继续只补后端 API。
4. 保持 MVP 小闭环，先做本地可用体验，不提前引入复杂账号、多租户、计费或外部平台依赖。

## 产品范围

### 前端页面

后续 `apps/web/` 至少要提供：

- 项目列表：展示已有项目、状态、更新时间和入口。
- 项目创建：输入自然语言需求，创建 project，并生成初始 task。
- 项目工作台：展示项目目标、任务列表、任务状态、执行入口和阶段结果。
- 对话/任务入口：让用户以自然语言继续补充需求，形成 task 或 task 更新。
- 文件视图：查看绑定 sandbox workspace 的文件列表和文件内容。
- 日志视图：查看 task 运行日志、stdout、stderr、验证状态和错误信息。
- 预览入口：展示本地预览地址或预览状态。
- 部署入口：展示部署动作入口、部署状态和结果链接占位。

### 后端 API

control-plane 后续必须支撑前端主路径：

- Project / Task：创建、列表、详情、任务创建和状态更新。
- Task execution：运行命令、记录执行结果、绑定 sandbox、回写验证状态。
- Logs：按 task 读取日志快照。
- Files：按 task 读取 workspace 文件列表和文件内容。
- Preview：按 task 或 project 返回预览状态和 URL。
- Deploy：记录部署请求、状态和结果链接，第一版可为本地占位实现。

### Agent 与 Runtime

主监督 Agent 继续负责制定设计、plan、实现、测试、总结、commit 和 push。Runtime Agent 与 K8s Sandbox 是执行层，不再被视为最终产品本身。每次推进都要判断该阶段是否需要前端入口或页面验证。

## 非目标

- 不做像素级复制 Coze。
- 不做完整账号体系、组织、多租户、计费或权限平台。
- 不引入必须依赖外部付费资源才能完成本地验证的能力。
- 不让用户承担中间决策和阶段确认；用户只做最终验收。

## 阶段要求

1. 范围治理阶段：更新规则、路线图、自动化 prompt、handover、索引和总结。
2. 前端基础阶段：新增 `apps/web/`，实现项目列表、项目创建和项目工作台骨架。
3. 前后端联调阶段：前端接入 Project / Task / Task run / Task logs API。
4. 文件视图阶段：补齐 task workspace 文件列表和文件内容 API，并在页面展示。
5. 预览/部署阶段：提供预览和部署入口，先实现本地可验证占位，再接入真实执行链路。

## 验证要求

- 文档阶段：运行 `git diff --check`、control-plane 测试、control-plane 构建和 runtime-agent Go 测试。
- 前端阶段：必须运行前端测试、前端构建；启动本地页面后使用 Browser Use 或等价方式验证项目创建主路径。
- sandbox 执行链路阶段：必须运行 Docker 或 K8s 级验证。
- 每个阶段完成后必须写总结、更新 handover、commit 并 push。

## 成功标准

1. 主监督 Agent 每次醒来都会把前后端用户产品作为最终目标的一部分。
2. README、AGENTS、路线图、plan、summary 和 handover 均登记本范围。
3. 下一阶段能直接开始实现 `apps/web` 前端基础工作台。
4. 项目不再被理解为单纯 Runtime Agent 或后端 API 实验。
