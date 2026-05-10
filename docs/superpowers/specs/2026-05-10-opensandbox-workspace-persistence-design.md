# OpenSandbox Workspace 持久化设计

## 背景

`vibe_work` 的真实运行态在 control-plane 中已收敛为 `openSandbox`。Docker 和 Kubernetes 是 OpenSandbox server 的后端 runtime 配置，不应在 Java control-plane 中形成两套 gateway 或两套业务模式。workspace 持久化也应遵循同一原则：项目、session、agent-dialog 和 Web 只认容器内路径，底层存储差异由 OpenSandbox adapter 和运行配置处理。

OpenSandbox 1.0.10 SDK 已支持 `Volume` 和 `PVC` 模型。`pvc.claimName` 是 runtime-neutral 抽象：Docker runtime 映射为 Docker named volume，Kubernetes runtime 映射为 Kubernetes PVC。

## 目标

1. `control-plane` 在真实 OpenSandbox 模式创建 sandbox 时，可以为项目 workspace 挂载持久卷。
2. Docker 与 Kubernetes 共享同一套业务调用路径，只通过配置和 OpenSandbox adapter 差异化。
3. workspace 和 `.agent-state` 位于同一个持久化 workspace 路径下，保证文件、transcript、provider resume 状态可以跟随项目恢复。
4. 不手写 OpenSandbox HTTP，不在 service/controller 泄漏 OpenSandbox SDK 类型。

## 非目标

1. 本次不实现 Kubernetes PVC 的独立 Java client 创建逻辑。
2. 本次不直接调用 Docker CLI 或 Kubernetes API。
3. 本次不实现 OSSFS、hostPath、NFS 等其他 volume backend。
4. 本次不改变 Web 与 agent-dialog 的文件 API。

## 设计

### 统一抽象

业务层继续传递：

- `projectId`
- `agentSessionId`
- `workspacePath`
- `stateRoot`

真实 OpenSandbox adapter 根据 `projectId` 和配置生成一个 OpenSandbox `Volume`：

```text
name: project-workspace
pvc.claimName: vibe-work-<sanitized-project-id>
mountPath: <workspacePath>
readOnly: false
```

`workspacePath` 默认仍是 `/workspace/projects/<workspaceKey>`。`ProjectServiceImpl.resolveStateRoot` 已将 state root 解析为 `<workspacePath>/.agent-state`，因此 `.agent-state` 会落在同一个持久卷内。

### 配置

在 `vibe-work.sandbox.<mode>` 下新增 workspace persistence 配置：

```yaml
workspace-persistence-enabled: true
workspace-volume-name: project-workspace
workspace-volume-claim-prefix: vibe-work
workspace-volume-create-if-not-exists: true
workspace-volume-delete-on-sandbox-termination: false
workspace-volume-storage-class:
workspace-volume-storage: 5Gi
workspace-volume-access-modes: ReadWriteOnce
```

含义：

- Docker：`claimName` 对应 Docker named volume。
- Kubernetes：`claimName` 对应同 namespace 下 PVC。
- `createIfNotExists=true` 时由 OpenSandbox server 按 runtime 后端自动创建。
- `deleteOnSandboxTermination=false` 是默认安全值，避免删除 sandbox 时误删项目 workspace。

### Adapter 边界

`control-plane-opensandbox` 是唯一把配置翻译成 OpenSandbox SDK `Volume/PVC` 的位置。

```text
ProjectServiceImpl
  -> SandboxGateway.create(CreateSandboxRequest)
    -> AbstractOpenSandboxGateway
      -> Sandbox.builder().volumes(...)
      -> OpenSandbox JVM SDK
```

`ProjectServiceImpl` 不判断 Docker/K8s，也不接触 OpenSandbox `Volume` 类型。

## 错误处理

1. workspace 持久化关闭时，不向 OpenSandbox SDK 传 volume。
2. `projectId` 会被规范化为 DNS label 兼容的 `claimName`，避免下划线等非法字符。
3. 如果 OpenSandbox server 不支持 volume 或 PVC 创建失败，错误沿用现有 `OpenSandbox create failed` 路径回传到 sandbox binding 的 `lastError`。

## 测试

1. `SandboxRuntimePropertiesTest` 覆盖新增配置绑定与默认值。
2. `AbstractOpenSandboxGatewayTest` 覆盖：
   - 开启持久化时生成 PVC volume。
   - 关闭持久化时不生成 volume。
   - `projectId` 被规范化为合法 `claimName`。
3. 运行 `mvn -f apps/control-plane/pom.xml test` 验证全量 control-plane。

## 文档更新

1. 更新 `docs/modules/control-plane/ARCHITECTURE.md`，记录 workspace persistence adapter 边界。
2. 更新 `docs/modules/control-plane/FLOWS.md`，记录创建 sandbox 时的持久卷挂载流程。
3. 更新 `docs/modules/control-plane/TASKS.md`，登记本次任务。
