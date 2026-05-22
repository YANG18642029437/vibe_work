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
- 保存项目级 Git remote 元数据和加密凭证引用，不保存 transient Git 状态。

## Entry Points

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/ProjectBizService.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- `apps/control-plane/control-plane-agent-dialog/src/main/java/com/vibework/controlplane/agentdialog/AgentDialogClient.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/interfaces/SandboxGateway.java`
- `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`

## Read Next

- 架构与目录：`ARCHITECTURE.md`
- 核心流程：`FLOWS.md`
- 修改历史：`TASKS.md`
- Session Runtime 规格：`../../openspec/specs/session-runtime/spec.md`
- 版本控制协议：`../../protocols/workspace-version-control.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run app: `bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run`
- Test: `bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test`
- Package: `bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml package`

## Runtime Modes

### fakeSandbox（本地联调默认）

```bash
VIBE_WORK_SANDBOX_MODE=fakeSandbox \
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

### openSandbox（真实 OpenSandbox）

```bash
IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s \
  --source=. \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --tag="${IMAGE_TAG}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD \
  --services=agent-dialog

VIBE_WORK_SANDBOX_MODE=openSandbox \
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081 \
OPEN_SANDBOX_USE_SERVER_PROXY=false \
AGENT_DIALOG_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog:${IMAGE_TAG}" \
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh \
OPEN_SANDBOX_CODEX_SANDBOX_MODE=danger-full-access \
AGENT_DIALOG_PORT=8080 \
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

Docker/Kubernetes 是 OpenSandbox server 的 runtime 后端配置，control-plane 只连接一个 OpenSandbox server，不再区分 `dockerOpenSandbox` / `kubernetesOpenSandbox` 两套模式。旧模式字符串仍作为过渡别名映射到 `openSandbox`。

## Hard Rules

- OpenSandbox 生命周期、端口 endpoint 解析、命令、文件等 sandbox 能力必须通过官方 JVM SDK 使用。
- `control-plane` 不代理 Web 运行期消息、SSE、workspace 文件、transcript 或 approval。
- Web 运行期应直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API。
- 密钥只允许通过环境变量或 Kubernetes Secret 注入，不写入仓库。
- fake sandbox 只能服务本地 MVP 验收，不能反向污染 OpenSandbox gateway 边界。
