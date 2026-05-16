# Architecture

## Module Role

`control-plane` 是 Web 和 OpenSandbox/agent-dialog 之间的 Java 控制面。它负责项目元数据、项目唯一 session、sandbox binding、preview descriptor 和 `agent-dialog` session 创建/恢复，不承载 agent turn 的实时消息流。

## Maven Modules

```text
apps/control-plane/
├── control-plane-app/                 # Spring Boot app、controller、biz/service、mapper、entity/view、bean wiring
├── control-plane-agent-dialog/        # control-plane 调用 agent-dialog session API 的 client port/adapter
├── control-plane-common/              # 共享 ID、异常、响应、Provider、entity、跨模块 DTO
├── control-plane-opensandbox/         # OpenSandbox official JVM SDK adapter
├── control-plane-postgres-mybatis/    # MyBatis Plus / PostgreSQL / Flyway 支撑
└── control-plane-sandbox-core/        # SandboxGateway port、sandbox DTO/VO/BO、fake gateway
```

## Key Components

| Component | Responsibility | Notes |
|---|---|---|
| `ProjectController` | 暴露 `/projects`、`/projects/{id}/session`、`/projects/{id}/preview` 和兼容文件 API | 只做请求映射和 biz service 调用 |
| `ProjectBizService` | controller 与核心 service 之间的应用门面 | 将 HTTP DTO 转为 command/enum |
| `ProjectServiceImpl` | 编排 project、agent session、sandbox binding、agent-dialog session 和 preview | 当前核心业务入口 |
| `ProjectMapper` / `AgentSessionMapper` / `SandboxBindingMapper` | MyBatis Plus 持久化 mapper | 操作 `Project`、`AgentSession`、`SandboxBinding` |
| `AgentDialogClient` | 定义 control-plane 到 agent-dialog 的 session 创建/恢复端口 | 不承载 SSE 或 turn 消息 |
| `HttpAgentDialogClient` | 通过 HTTP 调用 sandbox 内 agent-dialog 的 `POST /v1/sessions` | 位于 `control-plane-agent-dialog` |
| `SandboxGateway` | 定义 sandbox 创建和 preview 查询能力 | 位于 `control-plane-sandbox-core/interfaces` |
| `FakeSandboxGateway` | 本地 fake runtime 的 sandbox 适配 | 返回固定 agent-dialog base URL 和 preview URL |
| `OpenSandboxGateway` | OpenSandbox official JVM SDK 适配 | 创建 sandbox、解析 agent-dialog/preview endpoint |
| `OpenSandboxProperties` | OpenSandbox、镜像、端口、启动命令和 provider 环境配置 | 不应记录敏感凭证值 |

## Boundaries

- controller 层只处理 HTTP 请求、路径参数和响应包装。
- biz 层做轻量入参转换，不承载复杂业务状态。
- service 层负责项目/session/sandbox/agent-dialog 编排。
- mapper 层只做持久化访问，不调用外部 HTTP 或 SDK。
- sandbox-core 只定义接口、fake 实现和 sandbox 数据模型，不依赖 OpenSandbox SDK。
- opensandbox 模块是唯一直接调用 OpenSandbox official JVM SDK 的位置。
- agent-dialog 模块只负责 control-plane 到 agent-dialog 的 session API client，不处理浏览器 SSE 或 turn 消息。
- Web 运行期消息、SSE、workspace 文件、transcript、approval 直接打到 `agent-dialog`，不经过 control-plane 中转。

## Data Ownership

- Java 控制面持有 `Project`、`AgentSession`、`SandboxBinding`、preview view 等控制面数据。
- sandbox 内 `agent-dialog` 持有 provider runtime 状态、transcript、approval、workspace 文件读取。
- workspace 内容属于 sandbox workspace，不由 control-plane 文件接口作为真实来源。
- 真实 OpenSandbox 模式下，workspace 持久卷由 `control-plane-opensandbox` 在 adapter 层挂载；Docker runtime 映射为 Docker named volume，Kubernetes runtime 映射为 PVC。

## Constraints

- `CreateSandboxRequest` 需要携带 `projectId`、`agentSessionId`、`provider`、`runnerMode`、`workspacePath`。
- `ProjectServiceImpl` 对同一个 project 维持单个 agent session，新的 browser client 会形成接管语义。
- `stateRoot` 当前按 workspace path 解析为 `<workspacePath>/.agent-state`。
- workspace 默认根来自 `AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT`，项目级目录由 `workspaceKey` 解析。
- `AbstractOpenSandboxGateway.workspaceVolumesFor` 只使用 OpenSandbox official JVM SDK 的 `Volume/PVC` 模型，不手写 OpenSandbox HTTP，也不直接调用 Docker/K8s API。
- preview 只查询 endpoint descriptor，不负责自动启动用户应用。
- 本地 fake mode 可以跳过真实 OpenSandbox，但不能改变公开 API 的语义。
