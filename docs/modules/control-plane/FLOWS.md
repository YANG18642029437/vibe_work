# Core Flows

## 创建项目

### Goal

创建项目元数据，先不启动 sandbox。

### Trigger

`POST /projects`

### Steps

1. `ProjectController.createProject` 接收 `name`、`description`、`provider`。
2. `Provider.fromWireValue` 将前端 provider 字符串转换为内部枚举。
3. `ProjectBizService.createProject` 包装为 `CreateProjectCommand`。
4. `ProjectServiceImpl.createProject` 生成 `projectId` 和 `workspaceKey`，写入 `Project`。
5. 返回 `ProjectCardView`，其中 `sandboxStatus` 在没有 binding 时为 `not_started`。

### Key Files

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/ProjectBizService.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Project.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/ProjectCardView.java`

### Tests

- `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

## 打开工作台并确保 session

### Goal

进入项目工作台时创建或恢复项目唯一 session，并返回 Web 直连 `agent-dialog` 所需的信息。

### Trigger

`POST /projects/{projectId}/session`

### Steps

1. `ProjectController.createSession` 接收 `browserClientId` 和可选 `workspacePath`。
2. `ProjectBizService.createOrGetSession` 包装为 `CreateProjectSessionCommand`。
3. `ProjectServiceImpl.createOrGetSession` 查询项目和现有 `AgentSession`。
4. 如果浏览器 client 变化，设置 `replacedPrevious=true`，用于 Web 展示接管语义。
5. 如果没有 ready sandbox binding，调用 `SandboxGateway.create` 创建 sandbox。
6. fake mode 由 `FakeSandboxGateway` 返回本地 `agentDialogBaseUrl`。
7. OpenSandbox mode 由 `OpenSandboxGateway` 使用 official JVM SDK 创建 sandbox 并解析 `agent-dialog` endpoint。
8. 当 workspace persistence 开启时，`AbstractOpenSandboxGateway` 为 sandbox 挂载一个 OpenSandbox `pvc` volume：Docker runtime 对应 named volume，Kubernetes runtime 对应 PVC，挂载点是 `workspacePath`。
9. `.agent-state` 由 `ProjectServiceImpl.resolveStateRoot` 放在 `<workspacePath>/.agent-state`，随 workspace 持久卷一起保留。
10. 如果未跳过 agent-dialog session，`AgentDialogClient.createSession` 向容器内服务发送创建或恢复请求。
11. 返回 `ProjectSessionView`，包含 `agentDialogPublicBaseUrl`、workspace、runtime defaults、capabilities、runtime access 和 browser lease。

### Key Files

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/AgentSession.java`
- `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SandboxBinding.java`
- `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/dto/CreateAgentDialogSessionRequest.java`
- `apps/control-plane/control-plane-agent-dialog/src/main/java/com/vibework/controlplane/agentdialog/AgentDialogClient.java`
- `apps/control-plane/control-plane-agent-dialog/src/main/java/com/vibework/controlplane/agentdialog/impl/HttpAgentDialogClient.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/interfaces/SandboxGateway.java`
- `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`

### Change Points

- 修改 session 响应字段时，同步 `ProjectSessionView`、Web `control-plane-client.ts` 和相关测试。
- 修改 OpenSandbox 创建参数时，只改 `OpenSandboxGateway` / `OpenSandboxProperties`，不要在 controller 或 service 层手写 OpenSandbox HTTP。
- 修改 workspace 持久化策略时，优先调整 `vibe-work.sandbox.*.workspace-*` 配置和 `AbstractOpenSandboxGateway.workspaceVolumesFor`，不要让 `ProjectServiceImpl` 分叉 Docker/K8s 业务流程。

## Preview descriptor

### Goal

让 Web 能查询 sandbox 内用户应用预览 URL。

### Trigger

`GET /projects/{projectId}/preview?port=<port>`

### Steps

1. `ProjectController.getPreview` 将 project id 和可选 port 传给 `ProjectBizService.getPreview`。
2. `ProjectServiceImpl.getPreview` 检查项目和 sandbox binding。
3. 没有 sandbox 时返回 `not_configured` 和 `SANDBOX_NOT_STARTED`。
4. sandbox 非 ready 时返回 `starting` 和 `SANDBOX_NOT_READY`。
5. ready 时调用 `SandboxGateway.getPreview`。
6. fake gateway 基于配置端口返回本地 preview URL。
7. OpenSandbox gateway 通过 official JVM SDK resume sandbox 并调用 `sandbox.getEndpoint(port)`。

### Key Files

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/ProjectPreviewView.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/dto/PreviewRequest.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/vo/PreviewDescriptor.java`
- `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/impl/FakeSandboxGateway.java`
- `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`

## 兼容文件 API

### Goal

保留 control-plane 上的旧文件 API 入口，避免旧调用直接 404；真实 workspace 文件能力仍由 agent-dialog 提供。

### Trigger

- `GET /projects/{projectId}/files`
- `GET /projects/{projectId}/files/read?path=<path>`

### Steps

1. `ProjectController` 将请求转给 `ProjectBizService`。
2. `ProjectServiceImpl` 只校验 project 是否存在。
3. `listFiles` 返回 project id 和当前 sandbox binding 的 workspace path。
4. `readFile` 返回空内容占位。
5. Web 当前应使用 `agent-dialog-client.ts` 的 workspace API，不应依赖这组 deprecated API。

### Key Files

- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/FileListView.java`
- `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/FileReadView.java`

## Smoke 验收

### Fake runtime

```bash
./deploy/local-fake/start-agent-dialog.sh
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
bash ./deploy/local-fake/smoke-session-runtime.sh
bash ./deploy/local-fake/smoke-workbench-runtime.sh
```

### OpenSandbox runtime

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
bash ./deploy/local-k8s/with-env.sh control-plane ./deploy/local-k8s/smoke-opensandbox.sh --require-agent-dialog
```

### Notes

- smoke 脚本依赖 agent-dialog 和 control-plane 可访问。
- `ProjectSessionView.runtimeAccess.authMode` 当前由 control-plane 返回 `none`。
