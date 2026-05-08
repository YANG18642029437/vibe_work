# control-plane

## Summary

Java 后台控制面，负责项目、session、sandbox 生命周期，并向 Web 返回 `agent-dialog` 浏览器 API 的访问入口和运行期默认值。

## Path

`apps/control-plane`

## Tech Stack

- Language: Java 21
- Runtime: Spring Boot
- Build Tool: Maven
- Sandbox SDK: OpenSandbox official JVM SDK

## Responsibilities

- 创建、查询项目，并维护项目级 session。
- 按需创建 fake sandbox 或 OpenSandbox sandbox。
- 通过 `AgentDialogClient` 创建或恢复容器内 `agent-dialog` session。
- 返回 `runtimeDefaults`、`capabilities`、`runtimeAccess` 和 `browserLease`。
- 通过 `SandboxGateway` 查询 preview descriptor。

## Entry Points

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- `apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/SandboxGateway.java`
- `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`

## Read Next

- 架构与目录：`ARCHITECTURE.md`
- 核心流程：`FLOWS.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run app: `bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run`
- Test: `bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test`
- Package: `bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml package`

## Hard Rules

- OpenSandbox 生命周期、端口 endpoint 解析、命令、文件等 sandbox 能力必须通过官方 JVM SDK 使用。
- `control-plane` 不代理 Web 运行期消息、SSE、workspace 文件、transcript 或 approval。
- Web 运行期应直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API。
- 密钥只允许通过环境变量或 Kubernetes Secret 注入，不写入仓库。
- fake sandbox 只能服务本地 MVP 验收，不能反向污染 OpenSandbox gateway 边界。
