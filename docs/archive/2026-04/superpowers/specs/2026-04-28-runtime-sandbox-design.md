# K8s Runtime Sandbox MVP 设计

日期：2026-04-28

## 背景

目标是在 `vibe_work` 中实现一个可运行的最小原型，用来验证“云端 AI Agent + 容器 Runtime Agent + Sandbox 执行层”的架构。

当前本机已经具备 Docker Desktop Kubernetes 环境，并已经通过 Gas Town 和 LinkWork 的调研确认：更适合长期演进的方向不是把整个工作站放进一个长期 Pod，而是由控制面为具体任务创建独立 sandbox Pod，任务完成后保留结果或销毁执行环境。

## 目标

第一版只验证核心执行链路：

1. 控制面创建一个 K8s sandbox Pod。
2. Pod 内启动 Go 编写的 `runtime-agent`。
3. 控制面等待 runtime-agent readiness。
4. 控制面调用 runtime-agent 写入文件。
5. 控制面调用 runtime-agent 执行 shell 命令。
6. 控制面读取执行结果和日志。
7. 控制面删除 sandbox Pod。

## 非目标

第一版不做以下内容：

- 完整 Web IDE。
- 多租户账号系统。
- 长期账本、任务队列、权限审批流。
- 复杂镜像构建流水线。
- MCP 网关。
- AI 模型调用编排。
- 生产级安全隔离。
- 多集群调度。

这些能力可以在 MVP 链路跑通后分阶段引入。

## 总体架构

```text
用户 / 本地 CLI
  -> control-plane API
    -> Kubernetes API
      -> sandbox Pod
        -> runtime-agent
          -> /workspace 文件系统
          -> shell 子进程
```

### control-plane

控制面使用 TypeScript/Node 实现，负责：

- 创建 sandbox。
- 查询 sandbox 状态。
- 调用 runtime-agent API。
- 删除 sandbox。
- 提供端到端 demo 命令或 HTTP API。

控制面不直接进入容器执行命令，所有容器内操作必须通过 runtime-agent。

### runtime-agent

runtime-agent 使用 Go 实现，作为容器内唯一受控执行入口。

它提供 HTTP API：

- `GET /healthz`
- `POST /files/write`
- `GET /files/read`
- `GET /files/list`
- `POST /exec`
- `GET /logs`

第一版 runtime-agent 只服务于本地实验，不暴露到公网。

### sandbox Pod

每个 sandbox 对应一个 K8s Pod。第一版可以使用单容器模式：

```text
sandbox Pod
  -> runtime-agent container
    -> /workspace
```

后续可演进为双容器模式：

```text
sandbox Pod
  -> runtime-agent sidecar
  -> user-runtime container
```

双容器模式能更清楚地分离控制进程和用户命令进程，但第一版先用单容器降低复杂度。

## API 设计

### control-plane API

第一版控制面提供：

```http
POST   /sandboxes
GET    /sandboxes/:id
DELETE /sandboxes/:id
POST   /sandboxes/:id/files/write
GET    /sandboxes/:id/files/read?path=/workspace/index.html
GET    /sandboxes/:id/files/list?path=/workspace
POST   /sandboxes/:id/exec
GET    /sandboxes/:id/logs
```

示例：

```json
POST /sandboxes
{
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 3600
}
```

```json
POST /sandboxes/:id/exec
{
  "command": "ls -la /workspace",
  "timeoutMs": 10000
}
```

### runtime-agent API

runtime-agent 内部 API 与 control-plane 转发 API 基本一致，但只面向控制面调用。

命令执行响应：

```json
{
  "exitCode": 0,
  "stdout": "...",
  "stderr": "",
  "durationMs": 123
}
```

## 数据流

### 创建 sandbox

```text
POST /sandboxes
  -> control-plane 生成 sandboxId
  -> 创建 Pod
  -> Pod 启动 runtime-agent
  -> control-plane 轮询 /healthz
  -> 返回 sandboxId 和状态
```

### 写文件

```text
POST /sandboxes/:id/files/write
  -> control-plane 查找 Pod IP
  -> 调用 runtime-agent /files/write
  -> runtime-agent 校验路径必须在 /workspace 下
  -> 写入文件
  -> 返回结果
```

### 执行命令

```text
POST /sandboxes/:id/exec
  -> control-plane 调用 runtime-agent /exec
  -> runtime-agent 启动子进程
  -> 收集 stdout/stderr/exitCode
  -> 记录日志
  -> 返回执行结果
```

### 删除 sandbox

```text
DELETE /sandboxes/:id
  -> control-plane 删除 Pod
  -> 返回删除结果
```

## 安全边界

第一版安全边界只做最小约束：

- 所有文件操作限制在 `/workspace` 下，防止路径穿越。
- 命令执行设置 timeout。
- 命令输出大小设置上限。
- sandbox Pod 使用非 root 用户运行。
- Pod 默认不挂载宿主机敏感路径。
- API key、Token 不写入仓库。

第一版不会实现完整策略引擎。后续可以参考 LinkWork 的 executor 和 policy engine。

## K8s 设计

MVP 使用当前 Docker Desktop Kubernetes。

资源：

- Namespace：`vibe-work`
- Pod label：`app=vibe-work-sandbox`
- Service：第一版可选。控制面可以通过 Pod IP 调用 runtime-agent，减少资源数量。
- Workspace：第一版使用 `emptyDir`，删除 Pod 后数据消失。

后续扩展：

- PVC 持久化 workspace。
- NetworkPolicy 控制出站访问。
- Resource requests/limits。
- TTL controller 或后台清理器。

## 项目结构

计划结构：

```text
vibe_work/
  AGENTS.md
  README.md
  docs/
    superpowers/specs/
  apps/
    control-plane/
    runtime-agent/
  deploy/
    k8s/
  examples/
```

## 技术选型

### control-plane

- Node.js + TypeScript
- Fastify 或 Express
- `@kubernetes/client-node`
- `tsx` 作为开发运行器

推荐 Fastify，因为它更适合做轻量 API 服务，并且 schema 校验体验好。

### runtime-agent

- Go
- 标准库 `net/http`
- 标准库 `os/exec`
- 标准库 `filepath`

第一版不引入大型框架，保持单二进制、易容器化。

## 错误处理

控制面错误：

- Pod 创建失败：返回 `SANDBOX_CREATE_FAILED`。
- readiness 超时：删除 Pod 并返回 `SANDBOX_READY_TIMEOUT`。
- runtime-agent 不可达：返回 `RUNTIME_AGENT_UNAVAILABLE`。
- K8s API 异常：返回 `K8S_API_ERROR`。

runtime-agent 错误：

- 路径越界：返回 `PATH_OUTSIDE_WORKSPACE`。
- 命令超时：返回 `EXEC_TIMEOUT`。
- 输出过大：截断并标记 `truncated=true`。
- 子进程启动失败：返回 `EXEC_START_FAILED`。

所有错误响应使用稳定 JSON 格式：

```json
{
  "error": {
    "code": "EXEC_TIMEOUT",
    "message": "command exceeded timeout"
  }
}
```

## 测试策略

### runtime-agent

- 单元测试：路径校验、文件读写、命令 timeout、输出截断。
- 集成测试：启动本地 runtime-agent，调用 HTTP API。

### control-plane

- 单元测试：sandboxId 生成、K8s manifest 构造、错误映射。
- 集成测试：连接 Docker Desktop Kubernetes，创建 Pod，执行端到端文件写入和命令执行。

### 端到端演示

提供一个脚本：

```bash
pnpm demo
```

它执行：

```text
创建 sandbox
写入 /workspace/hello.txt
执行 cat /workspace/hello.txt
读取日志
删除 sandbox
```

## 成功标准

第一版完成时，必须能在本机跑通：

```text
1. 构建 runtime-agent 镜像
2. 启动 control-plane
3. 创建 sandbox Pod
4. 写入文件
5. 执行命令
6. 返回 stdout/stderr/exitCode
7. 删除 sandbox Pod
```

并且文档中记录：

- 启动命令。
- K8s 依赖。
- API 示例。
- 已知限制。

## 后续演进方向

- 接入 Codex：让 Codex 作为云端 Agent 调用 control-plane。
- 引入任务队列：Task 状态从 API 临时状态变成可查询任务实体。
- 引入持久 workspace：每个 sandbox 挂 PVC。
- 引入双容器模式：runtime-agent 与用户命令进程分离。
- 引入安全策略引擎：命令 allow/deny/approval。
- 引入 Web UI：展示 sandbox、日志、文件和执行结果。
- 与 Gas Town 集成：bead 分派到 sandbox Pod，完成后回写 merge queue。

## 自检

- 范围聚焦于 K8s Sandbox MVP，没有混入完整平台建设。
- 成功标准可验证。
- 错误码、API、目录结构和测试策略均有明确落点。
- 不包含明文密钥或不可执行的外部依赖假设。
