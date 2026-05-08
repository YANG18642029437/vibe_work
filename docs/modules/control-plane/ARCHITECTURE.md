# Architecture

## Module Role

`control-plane` 是 Web 和 OpenSandbox/agent-dialog 之间的 Java 控制面。它负责资源生命周期和 session 元数据编排，不负责承载 agent turn 的实时消息流。

## Maven Modules

```text
apps/control-plane/
├── control-plane-app/                 # Spring Boot app、controller、HTTP client、bean wiring
├── control-plane-agent-session/       # project/session application service、domain record、repository port
├── control-plane-common/              # 共享 ID、Provider 枚举
├── control-plane-opensandbox/         # OpenSandbox official JVM SDK adapter
├── control-plane-postgres-mybatis/    # PostgreSQL/Flyway/MyBatis 持久化准备
└── control-plane-sandbox-core/        # SandboxGateway port 与 sandbox DTO
```

## Key Components

| Component | Responsibility | Notes |
|---|---|---|
| `ProjectController` | 暴露 `/projects`、`/projects/{id}/session`、`/projects/{id}/preview` 等 HTTP API | 只做请求映射和 application service 调用 |
| `AgentSessionService` | 编排 project、agent session、sandbox binding、agent-dialog session | 当前核心业务入口 |
| `AgentDialogClient` | 定义 control-plane 到 agent-dialog 的 session 创建/恢复端口 | 不承载 SSE 或 turn 消息 |
| `HttpAgentDialogClient` | 通过 HTTP 调用 sandbox 内 agent-dialog 的 session API | 由 `control-plane-app` 装配 |
| `SandboxGateway` | 定义 sandbox 创建和 preview 查询能力 | 位于 `control-plane-sandbox-core` |
| `FakeSandboxGateway` | 本地 fake runtime 的 sandbox 适配 | 返回固定 agent-dialog base URL |
| `OpenSandboxGateway` | OpenSandbox official JVM SDK 适配 | 创建 sandbox、解析 agent-dialog/preview endpoint |
| `OpenSandboxProperties` | OpenSandbox、镜像、端口、启动命令和 provider 环境配置 | 不应记录敏感凭证值 |
| `ProjectPreviewView` | 对 Web 暴露 preview descriptor | 由 `AgentSessionService.getProjectPreview` 生成 |

## Boundaries

- controller 层只处理 HTTP 请求、路径参数和响应对象。
- application 层负责项目/session/sandbox/agent-dialog 的编排。
- sandbox-core 只定义接口和 DTO，不依赖 OpenSandbox SDK。
- opensandbox 模块是唯一直接调用 OpenSandbox official JVM SDK 的位置。
- app 模块负责 Spring Boot 启动、配置装配和 agent-dialog HTTP client。
- Web 运行期消息、SSE、workspace 文件、transcript、approval 直接打到 `agent-dialog`，不经过 control-plane 中转。

## Data Ownership

- Java 控制面持有 project、agent session、sandbox binding、preview view 等控制面数据。
- sandbox 内 `agent-dialog` 持有 provider runtime 状态、transcript、approval、workspace 文件读取。
- workspace 内容属于 sandbox workspace，不由 control-plane 文件接口作为真实来源。

## Constraints

- `CreateSandboxRequest` 需要携带 `projectId`、`agentSessionId`、`provider`、`runnerMode`、`workspacePath`。
- `AgentSessionService` 对同一个 project 维持单个 agent session，新的 browser client 会形成接管语义。
- `stateRoot` 默认落在 `/workspace/.agent-state/<projectId>`，workspace 默认落在 `/workspace/projects/<projectId>`。
- preview 只查询 endpoint descriptor，不负责自动启动用户应用。
- 本地 fake mode 可以跳过真实 OpenSandbox，但不能改变公开 API 的语义。
