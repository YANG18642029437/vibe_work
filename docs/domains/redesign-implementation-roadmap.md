# 重新设计实现路线

更新时间：2026-05-06

## 背景

`main` 仍处于设计和调研阶段，只记录了 K8s runtime sandbox MVP 与 Coze Coding 工作台体验。旧分支 `codex/open-sandbox-replacement` 证明了很多能力可以被实现，但一次性引入 Java 多模块、Web、pi-agent、OpenSandbox、agent-bridge、Codex/Claude provider、部署记录和大量归档文档，主线风险过高。

本路线从 `main` 重启，目标是先跑通一个用户可见、可测试、可提交的小闭环，然后再逐步吸收旧分支中已经验证过的概念。

## 推荐路线

采用“产品小闭环 + K8s 原生 sandbox + Java 控制面”的路线：

```text
项目列表 / 创建项目
  -> 创建任务或自然语言需求
  -> Java control-plane 创建 sandbox Pod
  -> runtime-agent 写文件、执行命令、读取日志
  -> Web 工作台展示文件、输出、日志和预览入口
  -> 总结、提交、推送和 handover
```

这条路线保留 Coze Coding 的关键产品体验，但不把 OpenSandbox 长连接 Agent Host 作为第一阶段前置条件。

## 关键边界

- 第一阶段不接入 OpenSandbox 官方 SDK。
- 第一阶段不新增 `agent-bridge`。
- 第一阶段不做完整 Codex/Claude 长连接对话。
- 第一阶段允许保留 task，但 task 只表达用户需求和执行记录，不承担容器协议职责。
- `apps/pi-agent` 先提供 planning API 和 rule-based fallback，模型 provider 接入作为独立阶段。
- 所有 provider key 只进入 `.env`、K8s Secret 或 `apps/pi-agent` 环境变量。

## 阶段拆分

### 阶段 1：仓库与运行骨架

建立 pnpm workspace、`.env.example`、`scripts/with-env.sh`、Java 多模块目录、Go runtime-agent 目录、Web 目录、K8s manifest 和 demo 入口。完成后必须有可执行的空服务 health check。

### 阶段 2：Runtime Agent

实现 Go runtime-agent 的 `/healthz`、`/files/write`、`/files/read`、`/files/list`、`/exec`、`/logs`。路径限制在 `/workspace`，命令有 timeout 和输出上限。

### 阶段 3：Java Control Plane

实现 project、task、sandbox 元数据表和 API。控制面通过 Kubernetes API 创建 Pod，等待 runtime-agent ready，并代理文件、命令和日志能力。

### 阶段 4：Web 工作台

实现项目列表、创建项目、任务输入、文件视图、日志/输出面板、预览入口和部署占位入口。第一版界面应是可操作工作台，不做营销落地页。

### 阶段 5：pi-agent planning

`apps/pi-agent` 提供 `/healthz` 和 `POST /v1/planning/build`，Java 只通过 `PI_AGENT_BASE_URL` 调用。第一版必须有 rule-based fallback。

### 阶段 6：端到端验证与治理闭环

提供 Docker 和 K8s 验证脚本，记录验证输出、总结文档和 handover。每个阶段完成后提交并推送当前分支。

## 验收标准

- 用户能在 Web 中创建项目并发起一个需求。
- 系统能创建 sandbox Pod，并在容器内写入文件和执行命令。
- Web 能展示 stdout、stderr、exitCode、文件列表、日志和预览入口。
- 所有关键能力有测试或脚本验证。
- 文档能让新会话从 `docs/AI_CONTEXT.md` 接手，不需要扫描旧分支全部历史。
