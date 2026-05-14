# Control Plane 具体实现设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 背景

当前基础需求设计已经确定主链路：

```text
apps/web
  -> apps/control-plane
     -> OpenSandbox
        -> sandbox container
           -> apps/agent-dialog
              -> Codex
              -> Claude
```

本设计细化 Java 后台控制面的具体实现。用户明确要求：

1. `control-plane-java` 修改名称为 `control-plane`。
2. 参考 Git 之前提交记录里的分模块设计。
3. 创建一份可用于后续实施的具体实现文档。

本设计只细化 `apps/control-plane`，不展开 `apps/web` 和 `apps/agent-dialog` 的内部实现。

## 版本更新（2026-05-08）

- `Provider.CODEX` 默认 `runnerMode` 已统一为 `codex_app_server`。
- `codex_exec` 在当前实现中不再使用。
- 本文档中历史出现的 `codex_exec` 示例仅用于回溯旧方案，不再作为现行实现依据。

## Git 历史参考

参考旧分支 `codex/open-sandbox-replacement` 的以下提交和文档：

- `42caf4f feat(java): modularize control-plane with mybatis-plus and k8s adapter`
- `f390e0c chore(java): enforce mybatis-plus complex sql xml convention`
- `b508544 feat: add java agent session control plane`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-java-multi-module-architecture-design.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-mybatis-plus-sql-convention-design.md`
- `docs/superpowers/specs/2026-04-30-java-agent-session-control-plane-design.md`
- `docs/superpowers/specs/2026-04-30-opensandbox-official-sdk-design.md`

可复用结论：

- 使用 Java 21 + Spring Boot + Maven 多模块。
- 保留 `control-plane-app`、`control-plane-common`、`control-plane-postgres-mybatis`、`control-plane-redis`、`control-plane-sandbox-core` 的拆分思想。
- 简单 CRUD 使用 MyBatis-Plus `BaseMapper` / `Wrapper`。
- 复杂 SQL 必须放入 `resources/mapper/*.xml`。
- 外部 HTTP 访问抽到 common 工具层，避免散落在业务服务里。
- OpenSandbox SDK 细节不能泄漏到 Controller 和业务编排层。
- Agent 会话只保存路由元数据，不保存完整消息表和事件表。

需要调整的地方：

- 根目录从旧的 `apps/control-plane-java` 改为 `apps/control-plane`。
- 旧的 `control-plane-k8s` 不再作为第一版执行适配器，替换为 `control-plane-opensandbox`。
- 旧的 `AgentBridgeClient` 命名改为 `AgentDialogClient`。
- 旧的 `bridge_*` 字段改为 `agent_dialog_*` 字段。
- 旧 task 账本不进入第一版主链路，第一版围绕 `project + agent_session + sandbox_binding`。
- 第一版采用项目级唯一运行态：一个 project 只对应一个 OpenSandbox sandbox 和一个 agent session，不允许同一项目创建第二个 session。

## 命名约定

### 目录命名

Java 控制面根目录固定为：

```text
apps/control-plane/
```

不再使用：

```text
apps/control-plane-java/
```

### Maven 坐标

根 Maven 项目：

```xml
<groupId>com.vibework</groupId>
<artifactId>control-plane</artifactId>
<version>0.1.0</version>
<packaging>pom</packaging>
```

模块 artifactId 继续使用清晰的子模块名：

- `control-plane-app`
- `control-plane-common`
- `control-plane-postgres-mybatis`
- `control-plane-redis`
- `control-plane-sandbox-core`
- `control-plane-opensandbox`
- `control-plane-agent-session`

### Java 包名

根包名保持：

```text
com.vibework.controlplane
```

原因：包名表达领域语义，不需要和目录名完全一致，且 `controlplane` 比 `control_plane` 更符合 Java 包习惯。

## 技术栈

- JDK 21
- Spring Boot 3.5.x
- Maven 多模块
- PostgreSQL
- Flyway
- MyBatis-Plus
- Redis 可选模块
- OpenSandbox JVM SDK：`com.alibaba.opensandbox:sandbox`
- Java `HttpClient` 作为 Agent Dialog 内部管理 HTTP client 底层
- JUnit 5 + Spring Boot Test + Mockito

OpenSandbox 调用约束：

- control-plane 调用 OpenSandbox 必须通过官方 JVM SDK。
- `OpenSandboxGateway` 是唯一允许接触 OpenSandbox SDK 类型的模块边界。
- 禁止在业务服务、Controller 或 common HTTP 工具中为 OpenSandbox 生命周期、文件、命令、端口解析手写 HTTP 请求。
- Java `HttpClient` 只用于调用容器内 `agent-dialog` 的内部管理 API，不用于代理 Web runtime SSE。

OpenSandbox SDK 依赖 Kotlin runtime，必须显式管理 `kotlinx-serialization-json-jvm` 与 `kotlinx-serialization-core-jvm` 版本，避免被 Spring Boot BOM 降级后出现运行时兼容问题。

### OpenSandbox SDK API 能力清单

参考来源：

- OpenSandbox 根 README：`https://github.com/alibaba/OpenSandbox`
- OpenSandbox Kotlin SDK README：`https://github.com/alibaba/OpenSandbox/blob/main/sdks/sandbox/kotlin/README.md`
- OpenSandbox API specs：`https://github.com/alibaba/OpenSandbox/blob/main/specs/README.md`

第一版 control-plane 只直接使用官方 JVM SDK 的 Sandbox 基础能力；底层 OpenAPI endpoint 仅作为理解 SDK 能力边界的参考，不在业务代码中手写调用。

#### 连接配置

SDK 类型与能力：

- `ConnectionConfig.builder()`
- `apiKey`
- `domain`
- `protocol`
- `requestTimeout`
- `debug`
- `headers`
- `connectionPool`
- `useServerProxy`

本项目使用方式：

- 从 `vibe-work.opensandbox.*` 配置构建 `ConnectionConfig`。
- 本地开发默认 `protocol=http`、`domain=127.0.0.1:8081` 或 `.env.control-plane` 中定义的 `OPEN_SANDBOX_BASE_URL`。
- 多 sandbox 场景共享 SDK connection pool。
- `useServerProxy=false` 为本地 Docker runtime 默认值，endpoint 直接返回 sandbox 暴露的宿主端口，便于 Web 直接连接 sandbox 内 `agent-dialog`。
- `useServerProxy=true` 时，endpoint、execd 和文件/命令访问优先走 OpenSandbox server proxy；第一版本地 smoke 不使用该模式。

#### Sandbox 创建与生命周期

SDK 类型与能力：

- `Sandbox.builder()`
- `connectionConfig(config)`
- `image(imageUri)`
- `timeout(Duration)`
- `entrypoint(List<String>)`
- `resource(cpu/memory/gpu)`
- `env(key, value)`
- `metadata(key, value)`
- `networkPolicy(policy)`
- `readyTimeout(Duration)`
- `healthCheck(callback)`
- `sandbox.getInfo()`
- `sandbox.renew(Duration)`
- `sandbox.pause()`
- `sandbox.resume()`
- `sandbox.kill()`
- `sandbox.close()`

底层 specs 对应能力：

- `POST /sandboxes`
- `GET /sandboxes/{sandboxId}`
- `DELETE /sandboxes/{sandboxId}`
- `POST /sandboxes/{sandboxId}/pause`
- `POST /sandboxes/{sandboxId}/resume`
- `POST /sandboxes/{sandboxId}/renew-expiration`

本项目使用方式：

- `OpenSandboxGateway.create()` 负责创建运行 `agent-dialog` 的 sandbox。
- 创建时注入 `PROJECT_ID`、`AGENT_SESSION_ID`、`WORKSPACE_PATH`、`AGENT_DIALOG_PORT`、`AGENT_DIALOG_TOKEN` 和 provider Secret 引用。
- 内部 MVP 默认 sandbox TTL 为 1 小时，对应 `vibe-work.opensandbox.sandbox-timeout-seconds=3600`。
- 后续单独设计存活检测和自动续期方案；当前先记录 `expires_at` 并通过 `ProjectSessionView.sandbox.expiresAt` 返回给 Web。
- agent-dialog SSE 连接活跃应算作项目活跃信号，后续续期方案需要把 SSE 活跃纳入判断。
- 用户重新打开项目时，control-plane 先对旧 `opensandbox_id` 执行 `inspect/getInfo`。
- 如果旧 sandbox 仍为 `ready`，继续复用旧 sandbox、旧 workspace 和旧 agent-dialog endpoint。
- 如果旧 sandbox 为 `expired` / `deleted`，或 `inspect/getInfo` 失败，则创建新 sandbox。
- 如果旧 sandbox 为 `ready`，但 endpoint 解析失败或 `agent-dialog /healthz` 不可用，第一版按 sandbox 不可用处理，进入创建新 sandbox 流程。
- 创建新 sandbox 前不承诺恢复旧文件现场；workspace snapshot、持久卷或 git checkpoint 后续单独设计。
- `SandboxLifecycleService.renew()` 使用 SDK `renew` 续期，不直接拼 `renew-expiration` HTTP。
- 删除 session 或清理过期资源时使用 SDK `kill`。

#### Endpoint 解析

SDK 类型与能力：

- `sandbox.getEndpoint(port)`
- `SandboxEndpoint`

底层 specs 对应能力：

- `GET /sandboxes/{sandboxId}/endpoints/{port}`

本项目使用方式：

- `OpenSandboxGateway.resolveEndpoint(sandboxId, agentDialogPort)` 返回 control-plane 可访问的 `agent-dialog` base URL。
- 返回的 endpoint 写入 `vw_sandbox_bindings.agent_dialog_base_url`，并作为 `agentDialogPublicBaseUrl` 的来源返回给 Web。
- Web 不直接调用 OpenSandbox server API，但可以直连该项目 sandbox 暴露的 `agent-dialog` runtime API。

#### 命令执行

SDK 类型与能力：

- `sandbox.commands().run(String command)`
- `sandbox.commands().run(RunCommandRequest)`
- `RunCommandRequest.builder().command(...).handlers(...)`
- `ExecutionHandlers.builder()`
- `onStdout`
- `onStderr`
- `onExecutionComplete`
- `Execution`

底层 specs 对应能力：

- `POST /command`
- `DELETE /command`
- `GET /command/status/{session}`
- `GET /command/output/{session}`

本项目使用方式：

- 第一版主链路不通过 control-plane 远程执行 Codex/Claude 命令；Codex/Claude 进程由容器内 `agent-dialog` 管。
- control-plane 可在 smoke test 或诊断场景使用 SDK command API 检查容器环境，例如 `pwd`、`ls /workspace/projects/<projectId>`。
- 用户可见的命令输出来自 `agent-dialog` 的 `tool_started/tool_output` 事件，不来自 control-plane command API。

#### 文件操作

SDK 类型与能力：

- `sandbox.files().write(List<WriteEntry>)`
- `sandbox.files().readFile(path, charset, options)`
- `sandbox.files().search(SearchEntry)`
- `sandbox.files().deleteFiles(List<String>)`
- `WriteEntry.builder().path(...).data(...).mode(...)`
- `SearchEntry.builder().path(...).pattern(...)`

底层 specs 对应能力：

- `GET /files/info`
- `DELETE /files`
- `POST /files/permissions`
- `POST /files/mv`
- `GET /files/search`
- `POST /files/replace`
- `POST /files/upload`
- `GET /files/download`
- `POST /directories`
- `DELETE /directories`

本项目使用方式：

- `AgentSessionFileController` 通过 `SandboxGateway` 封装后的文件读取/搜索能力提供最小文件树和文件读取。
- 第一版不把文件内容写入 Java 数据库。
- `file_changed` 事件只触发 Web 刷新文件树或重新读取文件；diff 能力后续再基于 provider event 或 workspace snapshot 增强。

#### Sandbox 管理查询

SDK 类型与能力：

- `SandboxManager.builder()`
- `SandboxManager.listSandboxInfos(SandboxFilter)`
- `SandboxFilter.builder().states(...).pageSize(...).page(...)`
- `SandboxManager.killSandbox(sandboxId)`
- `PagedSandboxInfos`

底层 specs 对应能力：

- `GET /sandboxes`
- `DELETE /sandboxes/{sandboxId}`

本项目使用方式：

- 后台清理任务可通过 SDK manager 查询异常或过期 sandbox。
- 第一版不依赖 manager 做主链路状态判断；主链路以 `vw_sandbox_bindings` 加 `inspect/getInfo` 为准。

#### Snapshot

底层 specs 对应能力：

- `POST /sandboxes/{sandboxId}/snapshots`
- `GET /snapshots`
- `GET /snapshots/{snapshotId}`
- `DELETE /snapshots/{snapshotId}`

本项目使用方式：

- 第一版不启用 snapshot。
- 后续用于 workspace checkpoint、部署 source_ref 或任务回滚时，再补充 `SandboxGateway` snapshot 方法。

#### Diagnostics 与 Metrics

底层 specs 对应能力：

- `GET /sandboxes/{sandboxId}/diagnostics/logs`
- `GET /sandboxes/{sandboxId}/diagnostics/events`
- `GET /metrics`
- `GET /metrics/watch`

本项目使用方式：

- 第一版不作为主链路。
- 后续可用于 sandbox 失败排查、资源监控和 Web 运行状态面板。

#### Egress Policy

SDK/底层 specs 能力：

- 创建 sandbox 时配置 `networkPolicy`。
- egress sidecar 支持 `GET /policy` 和 `PATCH /policy`。

本项目使用方式：

- 第一版只在 `Sandbox.builder().networkPolicy(...)` 里保留出站策略配置入口。
- 运行时动态修改 egress policy 后续再做，不在 control-plane 业务层手写 sidecar HTTP。

## 模块结构

```text
apps/control-plane/
  pom.xml
  control-plane-app/
  control-plane-common/
  control-plane-postgres-mybatis/
  control-plane-redis/
  control-plane-sandbox-core/
  control-plane-opensandbox/
  control-plane-agent-session/
```

### `control-plane-app`

职责：

- Spring Boot 启动入口。
- HTTP Controller。
- DTO / VO。
- 全局异常映射装配。
- 只做请求入口和响应组装，不直接调用 OpenSandbox SDK。

主要包：

```text
com.vibework.controlplane
  ControlPlaneApplication
  controller
  dto
  vo
  exception
```

Controller 第一版范围：

- `HealthController`
- `ProjectController`
- `AgentSessionController`
- `AgentSessionFileController`
- `DeploymentController`

### `control-plane-common`

职责：

- 统一配置。
- 统一异常。
- ID 生成。
- 时间工具。
- HTTP client 支撑。
- 内部 HTTP 工具。
- 敏感信息脱敏工具。

主要类型：

- `VibeWorkProperties`
- `AppException`
- `ErrorCode`
- `IdGenerator`
- `HttpClientSupport`
- `SecretMasker`

`VibeWorkProperties` 配置前缀：

```yaml
vibe-work:
  opensandbox:
    enabled: true
    base-url: http://127.0.0.1:8080
    api-key: ${OPEN_SANDBOX_API_KEY:}
    use-server-proxy: false
    sandbox-image: vibe-work/agent-dialog:local
    agent-dialog-port: 8787
    sandbox-timeout-seconds: 3600
  agent-dialog:
    token: ${AGENT_DIALOG_TOKEN:}
    request-timeout-ms: 30000
  database:
    slow-query-threshold-ms: 500
```

### `control-plane-postgres-mybatis`

职责：

- PostgreSQL schema。
- Flyway migration。
- MyBatis-Plus 配置。
- Entity / Mapper / XML SQL。

主要包：

```text
com.vibework.controlplane.domain.entity
com.vibework.controlplane.mapper
com.vibework.controlplane.config
```

第一版表：

- `vw_projects`
- `vw_agent_sessions`
- `vw_sandbox_bindings`
- `vw_deployments`

不创建：

- `vw_agent_messages`
- `vw_agent_events`

约束：

- `vw_agent_sessions.project_id` 必须具备唯一约束。
- `vw_sandbox_bindings.project_id` 必须具备唯一约束。
- 第一版不支持一个 project 下多 session 历史列表；如需重新开始，需要删除或重建项目级 session/sandbox。

### `control-plane-redis`

职责：

- Redis 自动装配。
- 第一版只提供可选能力，不作为核心链路强依赖。
- 后续可用于短期运行态、幂等锁、浏览器 token 黑名单和连接状态缓存。

第一版要求：

- 没有 Redis 时主服务仍可启动。
- Redis 相关 Bean 使用条件装配。

### `control-plane-sandbox-core`

职责：

- 定义 sandbox 领域接口。
- 定义与 OpenSandbox 无关的领域模型。
- 管理 sandbox binding 的生命周期状态。

主要类型：

- `SandboxGateway`
- `SandboxLifecycleService`
- `CreateSandboxCommand`
- `SandboxHandle`
- `SandboxEndpoint`
- `SandboxBindingService`

`SandboxGateway` 接口：

```java
public interface SandboxGateway {
    SandboxHandle create(CreateSandboxCommand command);

    SandboxHandle inspect(String sandboxId);

    SandboxEndpoint resolveEndpoint(String sandboxId, int port);

    void renew(String sandboxId, Duration ttl);

    void delete(String sandboxId);
}
```

### `control-plane-opensandbox`

职责：

- 使用 OpenSandbox JVM SDK 实现 `SandboxGateway`。
- 封装 SDK 连接配置、认证、endpoint 解析和异常映射。
- 提供 agent-dialog `/healthz` readiness 检查。
- 不暴露 OpenSandbox SDK 类型给上层。
- 不提供任何绕过官方 SDK 的 OpenSandbox HTTP fallback。

主要类型：

- `OpenSandboxGateway`
- `OpenSandboxPropertiesMapper`
- `AgentDialogHealthChecker`
- `OpenSandboxExceptionMapper`

创建 sandbox 时必须注入：

- `PROJECT_ID`
- `AGENT_SESSION_ID`
- `AGENT_DIALOG_HOST=0.0.0.0`
- `AGENT_DIALOG_PORT=8787`
- `AGENT_DIALOG_TOKEN`
- `WORKSPACE_PATH=/workspace/projects/<projectId>`
- Codex/Claude 所需环境变量或 Secret 引用

### `control-plane-agent-session`

职责：

- 编排 `project -> agent session -> sandbox -> agent-dialog` 主链路。
- 保证每个 project 只有一个 active agent session 和一个 active sandbox binding。
- 提供 Agent Dialog client。
- 调用 Agent Dialog 内部管理 API 创建 session、检查 readiness。
- 不代理消息、SSE、interrupt、approval 和 transcript runtime API。
- 更新 session 状态和 last active 时间。

主要类型：

- `ProjectService`
- `AgentSessionService`
- `AgentDialogClient`
- `DeploymentService`
- `AgentSessionViewAssembler`

`AgentDialogClient` 内部 API：

```text
GET    /healthz
POST   /v1/sessions
GET    /v1/sessions/{agentDialogSessionId}
```

`AgentDialogClient` 负责添加：

```text
Authorization: Bearer <AGENT_DIALOG_TOKEN>
```

如果 token 未配置，本地开发允许无 token，但必须在启动日志中输出非生产警告。

## 模块依赖

```text
control-plane-app
  -> control-plane-common
  -> control-plane-postgres-mybatis
  -> control-plane-sandbox-core
  -> control-plane-opensandbox
  -> control-plane-agent-session
  -> control-plane-redis

control-plane-agent-session
  -> control-plane-common
  -> control-plane-postgres-mybatis
  -> control-plane-sandbox-core

control-plane-opensandbox
  -> control-plane-common
  -> control-plane-sandbox-core

control-plane-sandbox-core
  -> control-plane-common

control-plane-postgres-mybatis
  -> control-plane-common

control-plane-redis
  -> control-plane-common
```

禁止依赖：

- `control-plane-common` 不得依赖任何业务模块。
- `control-plane-postgres-mybatis` 不得依赖 `control-plane-app`。
- `control-plane-opensandbox` 不得依赖 Controller、DTO 或 VO。
- Controller 不得直接依赖 OpenSandbox SDK 类型。

## 数据模型

### `vw_projects`

| 字段 | 类型 | 说明 |
|---|---|---|
| `project_id` | varchar(64) | 主键 |
| `name` | varchar(128) | 项目名称 |
| `description` | text | 项目描述 |
| `provider` | varchar(32) | 项目固定 provider：`codex` / `claude`，创建后第一版不允许修改 |
| `runner_mode` | varchar(64) | 由 provider 决定的默认 runner mode：`codex_app_server` / `claude_sdk` |
| `workspace_key` | varchar(128) | workspace 标识 |
| `status` | varchar(32) | `active` / `archived` |
| `created_at` | timestamptz | 创建时间 |
| `updated_at` | timestamptz | 更新时间 |

### `vw_agent_sessions`

| 字段 | 类型 | 说明 |
|---|---|---|
| `agent_session_id` | varchar(64) | 主键 |
| `project_id` | varchar(64) | 项目 ID，唯一 |
| `provider` | varchar(32) | `codex` / `claude` |
| `runner_mode` | varchar(64) | `codex_app_server` / `claude_sdk` |
| `agent_dialog_session_id` | varchar(128) | 容器内 agent-dialog session ID |
| `external_session_id` | varchar(256) | provider 原生 session ID |
| `session_status` | varchar(32) | `creating` / `ready` / `running` / `waiting_approval` / `failed` / `terminated` |
| `last_error` | text | 最近一次创建或恢复失败原因，用于 Web 提示和排查 |
| `last_active_at` | timestamptz | 最近活动时间 |
| `active_browser_client_id` | varchar(128) | 当前占用该项目工作台的浏览器实例 ID |
| `browser_connected_at` | timestamptz | 当前浏览器工作台接管时间 |
| `created_at` | timestamptz | 创建时间 |
| `updated_at` | timestamptz | 更新时间 |

### `vw_sandbox_bindings`

| 字段 | 类型 | 说明 |
|---|---|---|
| `binding_id` | varchar(64) | 主键 |
| `project_id` | varchar(64) | 项目 ID，唯一 |
| `agent_session_id` | varchar(64) | Agent session ID |
| `opensandbox_id` | varchar(128) | OpenSandbox sandbox ID |
| `agent_dialog_base_url` | text | control-plane 和 Web 可访问的 agent-dialog endpoint |
| `workspace_path` | text | 容器内 workspace |
| `sandbox_status` | varchar(32) | `creating` / `ready` / `expired` / `deleted` / `failed` |
| `expires_at` | timestamptz | 过期时间 |
| `last_error` | text | 最近一次 OpenSandbox、endpoint 或 agent-dialog readiness 失败原因 |
| `created_at` | timestamptz | 创建时间 |
| `updated_at` | timestamptz | 更新时间 |

### `vw_deployments`

| 字段 | 类型 | 说明 |
|---|---|---|
| `deployment_id` | varchar(64) | 主键 |
| `project_id` | varchar(64) | 项目 ID |
| `agent_session_id` | varchar(64) | Agent session ID |
| `status` | varchar(32) | 部署状态 |
| `source_ref` | text | workspace 路径、commit 或快照标识 |
| `preview_url` | text | 预览 URL |
| `deploy_url` | text | 部署 URL |
| `logs` | text | 日志摘要 |
| `created_at` | timestamptz | 创建时间 |
| `updated_at` | timestamptz | 更新时间 |

## SQL 规范

沿用旧提交 `f390e0c` 的规则：

- 主键查询、单表简单条件和 `insert/updateById/deleteById/selectById` 可以使用 MyBatis-Plus。
- 多条件动态查询、多表 join、子查询、聚合、窗口函数、`order by + limit` 组合必须写在 `resources/mapper/*.xml`。
- 禁止在 Java 代码中使用 `.last("limit ...")` 注入复杂 SQL。

第一版必须提供 XML 示例：

- `AgentSessionMapper.xml`：按 projectId 查询唯一 session，查询项目工作台视图。
- `SandboxBindingMapper.xml`：按 projectId 查询唯一 ready binding。
- `DeploymentMapper.xml`：查询项目部署列表和最新部署。

## API 设计

### Health

```text
GET /healthz
```

返回：

```json
{
  "status": "ok",
  "service": "control-plane"
}
```

### Project

```text
POST /projects
GET  /projects
GET  /projects/{projectId}
```

语义：

- `POST /projects` 只创建 `vw_projects` 元数据。
- 创建项目时必须选择 provider：`codex` 或 `claude`。
- provider 是项目级固定属性，创建完成后第一版不允许修改。
- `runner_mode` 由 provider 派生：`codex -> codex_app_server`，`claude -> claude_sdk`。
- 创建项目不会创建 `vw_agent_sessions`。
- 创建项目不会创建 `vw_sandbox_bindings`。
- 创建项目不会调用 OpenSandbox，也不会连接 `agent-dialog`。
- 项目可以处于没有运行态的状态；用户进入项目工作台时，Web 必须调用 `POST /projects/{projectId}/session` 创建或恢复 session/sandbox。

创建请求：

```json
{
  "name": "Todo App",
  "description": "A small task tracker",
  "provider": "codex"
}
```

创建响应必须返回项目固定 provider 和派生 runnerMode，便于项目列表直接展示。

`GET /projects` 返回项目卡片 DTO，不要求逐个再查询 session：

```json
{
  "items": [
    {
      "projectId": "project_123",
      "name": "Todo App",
      "description": "A small task tracker",
      "provider": "codex",
      "runnerMode": "codex_app_server",
      "projectStatus": "active",
      "sandboxStatus": "not_started",
      "lastError": null,
      "lastEditedAt": "2026-05-07T03:00:00Z"
    }
  ]
}
```

`sandboxStatus` 取值：

- `not_started`：只有项目元数据，没有 agent session 或 sandbox binding。
- `creating`：session/sandbox 正在创建或上次创建失败后保持可重试状态。
- `ready`：sandbox 和 agent-dialog 可用。
- `expired`：sandbox 已过期。
- `deleted`：sandbox 已删除。
- `failed`：保留给后续不可自动重试的失败态；第一版创建失败仍优先保持 `creating`。

### Agent Session

```text
POST   /projects/{projectId}/session
GET    /projects/{projectId}/session
DELETE /projects/{projectId}/session
```

语义：

- `POST /projects/{projectId}/session` 是幂等的项目运行态懒创建入口。
- 该接口属于 Java control-plane，调用方是 Web，不是 `agent-dialog`。
- Web 不直接调用 `agent-dialog POST /v1/sessions`；只有 control-plane 在创建或恢复运行态时调用 agent-dialog 内部管理 API。
- Web 进入项目工作台时必须调用该接口；该接口成功后，项目工作台才连接 `agent-dialog` SSE 并允许发送消息。
- `POST /projects/{projectId}/session` 不允许覆盖项目 provider；provider 和 runnerMode 必须从 `vw_projects` 读取。
- 同一项目第一版只允许一个浏览器工作台访问；请求中的 `browserClientId` 会接管该项目的浏览器租约。
- 如果项目已存在 active session 和 ready sandbox binding，直接返回现有 `ProjectSessionView`。
- 如果项目没有 session，才创建 agent session、OpenSandbox sandbox 和 agent-dialog session。
- 第一版不提供“列出项目下多个 session”的 API。
- `POST` 和 `GET` 都返回同一个 `ProjectSessionView` 响应结构。

创建请求：

```json
{
  "workspacePath": "/workspace/projects/project_123",
  "browserClientId": "browser_abc123"
}
```

响应 `ProjectSessionView`：

```json
{
  "project": {
    "projectId": "project_123",
    "name": "Todo App",
    "provider": "codex",
    "runnerMode": "codex_app_server",
    "status": "active"
  },
  "session": {
    "agentSessionId": "as_123",
    "agentDialogSessionId": "adlg_123",
    "provider": "codex",
    "runnerMode": "codex_app_server",
    "sessionStatus": "ready",
    "externalSessionId": null,
    "lastActiveAt": "2026-05-06T08:00:00Z"
  },
  "sandbox": {
    "opensandboxId": "sbx_123",
    "sandboxStatus": "ready",
    "workspacePath": "/workspace/projects/project_123",
    "agentDialogPublicBaseUrl": "https://sandbox.example.com/proxy/8787",
    "expiresAt": "2026-05-06T09:00:00Z"
  },
  "runtimeAccess": {
    "authMode": "none"
  },
  "browserLease": {
    "browserClientId": "browser_abc123",
    "replacedPrevious": false
  }
}
```

约束：

- 不返回 provider key、OpenSandbox API key 或内部 `AGENT_DIALOG_TOKEN`。
- 内部 MVP 阶段 `runtimeAccess.authMode` 固定为 `none`，Web 直连 agent-dialog runtime API 暂不携带浏览器 token。
- 浏览器鉴权、stream token、cookie、CORS 收紧等安全能力后续单独设计，不阻塞第一版功能闭环。
- `browserClientId` 不是安全 token，只用于内部 MVP 的单浏览器接管和旧连接中断。

### Message

```text
不提供 control-plane message API。
```

Web 直接调用 `agent-dialog` runtime `/messages`。

### SSE

```text
不提供 control-plane SSE API。
```

行为：

- 第一版不提供该 control-plane SSE 代理接口。
- Web 直接连接 `agentDialogPublicBaseUrl + /v1/sessions/{agentDialogSessionId}/events/stream`。
- control-plane 只在 `GET /projects/{projectId}/session` 返回 `agentDialogPublicBaseUrl`、`agentDialogSessionId` 和 `runtimeAccess.authMode`。

### Control

```text
不提供 control-plane interrupt / approval 代理 API。
```

行为：

- 第一版不由 control-plane 代理这些 runtime 控制 API。
- Web 直接调用 `agent-dialog` runtime API。

### Files / Deployment

第一版通过 OpenSandbox files 能力实现最小只读入口；预览先不实现，只记录为后续待办：

```text
GET  /projects/{projectId}/files
GET  /projects/{projectId}/files/read
POST /projects/{projectId}/deployments
GET  /projects/{projectId}/deployments
```

部署第一版只保存记录，不做真实生产发布。

Files 访问前必须先校验项目运行态：

- 如果没有 session/binding，返回 `AGENT_SESSION_NOT_FOUND` 或引导 Web 先创建 session。
- 如果已有 binding，先执行 OpenSandbox `inspect/getInfo`。
- 如果 sandbox 已过期、已删除或 inspect 失败，更新 `sandbox_status`，返回 `SESSION_EXPIRED`，不在文件接口里静默创建新 sandbox。
- 如果 sandbox ready 但 endpoint 或 agent-dialog 健康检查不可用，按 sandbox 不可用处理，返回 `SESSION_EXPIRED` 或上游不可用错误，由 Web 提示用户重新连接。

预览后续待办：

- 后续再设计 `GET /projects/{projectId}/preview`、端口发现、启动命令和预览健康检查。
- 第一版 Web 右侧预览区域只展示占位状态，不调用 preview API。

## 主流程

### 创建 Project

```text
Controller
  -> ProjectService.createProject()
     -> 校验 provider 为 codex 或 claude
     -> 根据 provider 派生 runner_mode
     -> ProjectMapper.insert(status=active, provider, runner_mode)
     -> 返回 project
```

约束：

- 不创建 agent session。
- 不创建 sandbox binding。
- 不调用 OpenSandbox SDK。
- 不调用 `AgentDialogClient`。
- 不承诺 workspace 已存在；workspace 由后续 session/sandbox 创建流程初始化。

### 创建 Agent Session

```text
Controller
  -> AgentSessionService.createOrGetProjectSession()
     -> ProjectMapper.selectById()
     -> AgentSessionMapper.selectByProjectId()
     -> SandboxBindingMapper.findByProjectId()
     -> 获取 browserClientId，更新当前项目 active_browser_client_id
     -> 如果存在旧 browserClientId，标记 replacedPrevious=true
     -> 如果已存在 session/binding，先 OpenSandboxGateway.inspect(opensandboxId)
     -> 如果旧 sandbox ready，继续解析 endpoint 并检查 agent-dialog /healthz
     -> 如果旧 sandbox ready 且 agent-dialog 可用，直接返回现有 ProjectSessionView
     -> 如果旧 sandbox ready 但 agent-dialog 不可用，按 sandbox 不可用处理并创建新 sandbox
     -> 如果旧 sandbox expired/deleted/inspect 失败，创建新 sandbox
     -> 如果完全不存在 session/binding，从 project 读取 provider/runner_mode，AgentSessionMapper.insert(status=creating)
     -> SandboxLifecycleService.create()
        -> OpenSandboxGateway.create()
        -> OpenSandboxGateway.resolveEndpoint(agent-dialog port)
        -> AgentDialogHealthChecker.waitReady()
     -> SandboxBindingMapper.insert(status=ready)
     -> AgentDialogClient.createSession()
     -> AgentSessionMapper.update(agent_dialog_session_id, status=ready)
     -> 返回 ProjectSessionView(agentDialogPublicBaseUrl, runtimeAccess.authMode=none, browserLease)
```

单浏览器接管规则：

- Web 每个浏览器 tab 使用 `sessionStorage` 生成一个 `browserClientId`。
- 进入项目工作台时，Web 调用 `POST /projects/{projectId}/session` 并带上 `browserClientId`。
- control-plane 将该值写入 `vw_agent_sessions.active_browser_client_id`。
- 如果已有不同 `active_browser_client_id`，新浏览器接管该项目；旧浏览器后续 SSE 会被 `agent-dialog` 发送 `browser_takeover` 事件并关闭连接。
- 接管旧浏览器只中断旧浏览器访问，不主动中断容器内 provider run；新浏览器通过 replay/snapshot 接续当前状态。
- 第一版不允许同一项目多个浏览器同时保持工作台连接。

创建新 sandbox 失败处理：

- `OpenSandboxGateway.create()`、endpoint 解析、`AgentDialogHealthChecker.waitReady()` 或 `AgentDialogClient.createSession()` 任一失败时，`vw_agent_sessions.session_status` 保持 `creating`。
- 已插入的 `vw_sandbox_bindings` 如果存在，`sandbox_status` 同样保持 `creating`，记录 `last_error`，下一次 `POST /projects/{projectId}/session` 可继续重试。
- API 返回明确错误码和失败原因，Web 必须以弹窗或 toast 提示用户。
- 不把 session 直接置为 `failed`，避免用户需要手动清理才能重试。

过期检测触发点：

- 打开项目并请求 `GET /projects/{projectId}/session` 时。
- 创建或恢复运行态 `POST /projects/{projectId}/session` 时。
- 文件接口访问前。
- Web 直连 `agent-dialog` SSE 建连失败、推流断开或持续错误时，由 Web 回调 `GET /projects/{projectId}/session` 触发 control-plane inspect。

用户主动重置运行环境：

- 第一版不实现主动 reset API。
- 后续优化记录：增加 Web “重置运行环境”入口，由 control-plane kill 旧 sandbox 并创建新 sandbox。
- 重置前同样不承诺恢复旧文件现场，待 workspace snapshot 或持久卷方案完成后再增强。

### 发送消息

```text
Controller
  -> AgentSessionService.sendMessage()
  -> 第一版不代理发送消息
Web
  -> 直接调用 agent-dialog /messages
```

### SSE

```text
Web EventSource
  -> agentDialogPublicBaseUrl /v1/sessions/{agentDialogSessionId}/events/stream
  -> agent-dialog replay/live stream
```

## 错误模型

统一错误格式：

```json
{
  "error": {
    "code": "AGENT_SESSION_NOT_FOUND",
    "message": "agent session does not exist"
  }
}
```

核心错误码：

- `PROJECT_NOT_FOUND`
- `AGENT_SESSION_NOT_FOUND`
- `SANDBOX_BINDING_NOT_FOUND`
- `OPEN_SANDBOX_CREATE_FAILED`
- `OPEN_SANDBOX_ENDPOINT_UNAVAILABLE`
- `OPEN_SANDBOX_READY_TIMEOUT`
- `AGENT_DIALOG_UNAVAILABLE`
- `AGENT_DIALOG_REQUEST_FAILED`
- `AGENT_DIALOG_STREAM_FAILED`
- `APPROVAL_NOT_FOUND`
- `SESSION_EXPIRED`
- `VALIDATION_FAILED`

HTTP 状态：

- 400：请求字段错误。
- 404：project/session/approval 不存在。
- 409：session 状态不允许当前操作。
- 502：OpenSandbox 或 agent-dialog 上游失败。
- 504：OpenSandbox 或 agent-dialog readiness 超时。

## 配置与密钥

本地开发通过仓库根目录 `.env.control-plane`，脚本必须经由 `scripts/with-env.sh control-plane ...` 加载。

必需配置：

```dotenv
CONTROL_PLANE_PORT=8080
DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/vibe_work
DATABASE_USERNAME=vibe_work
DATABASE_PASSWORD=vibe_work
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081
OPEN_SANDBOX_API_KEY=
OPEN_SANDBOX_USE_SERVER_PROXY=false
AGENT_DIALOG_TOKEN=
AGENT_DIALOG_PORT=8787
AGENT_DIALOG_IMAGE=vibe-work/agent-dialog:local
```

provider key 不进入 Java 数据库。Java 只负责把 Secret 引用或运行环境传给 OpenSandbox sandbox 创建请求，日志必须脱敏。

## 测试策略

### 单元测试

- `ProjectServiceTest`
- `AgentSessionServiceTest`
- `SandboxLifecycleServiceTest`
- `AgentDialogClientTest`
- `OpenSandboxGatewayTest`
- `GlobalExceptionHandlerTest`

### 集成测试

- 使用 mock `SandboxGateway` 或 OpenSandbox SDK facade 验证 create / endpoint / delete，不在业务层 mock 手写 OpenSandbox HTTP。
- 使用 mock agent-dialog server 验证 create session 和 readiness。
- 使用 Testcontainers PostgreSQL 验证 Flyway migration 和 Mapper XML 查询。

### Smoke 验证

第一版实现完成后至少执行：

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am package
```

具备 OpenSandbox 本地服务时执行：

```bash
bash ./scripts/with-env.sh ./examples/control-plane-agent-dialog-smoke.sh
```

smoke 脚本必须覆盖：

1. `GET /healthz`
2. `POST /projects`
3. `POST /projects/{projectId}/session`
4. `GET /projects/{projectId}/session` 返回 `agentDialogPublicBaseUrl` 和 `runtimeAccess.authMode=none`
5. Web 直连 `agent-dialog /messages`
6. Web 直连 `agent-dialog /events/stream`

## 实施顺序建议

1. 建立 `apps/control-plane` Maven 多模块骨架。
2. 建立 common 配置、异常、ID、HTTP 工具。
3. 建立 PostgreSQL schema、Entity、Mapper 和 XML 查询。
4. 建立 sandbox-core 领域接口。
5. 建立 opensandbox adapter 和 mock 测试。
6. 建立 agent-session 服务和 AgentDialogClient。
7. 建立 Controller 和统一错误响应。
8. 建立 smoke 脚本与 README 运行说明。

## 非目标

- 不实现 `apps/agent-dialog` 内部 provider。
- 不实现 Web UI。
- 不引入复杂鉴权、多租户和权限审批。
- 不保存完整 agent messages/events。
- 不实现真实生产部署。
- 不保留 `apps/control-plane-java` 目录名。

## 验收标准

1. 文档和 README 中统一使用 `apps/control-plane`。
2. Maven root artifactId 为 `control-plane`。
3. Java 包名为 `com.vibework.controlplane`。
4. 旧 Java 多模块设计的核心边界被保留。
5. K8s adapter 被 OpenSandbox adapter 取代。
6. Agent Dialog 访问通过 `AgentDialogClient` 隔离。
7. Controller 不直接依赖 OpenSandbox SDK 或 agent-dialog HTTP 细节。
8. 复杂 SQL 规则明确落入 XML mapper。
9. 第一版测试和 smoke 验证路径清晰。
