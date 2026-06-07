# Sandbox Persistent Storage

`workspacePath` 和 `persistentStorageKey` 不是同一个概念。

```java
new SandboxPersistentStorage("local_path", workspacePath)
new SandboxPersistentStorage("pvc", claimName)
```

- `workspacePath`：sandbox 内或 fake runtime 访问 workspace 的路径。
- `persistentStorageKind`：当前只使用 `local_path` 或 `pvc`。
- `persistentStorageKey`：fake 模式为本地绝对路径；OpenSandbox 模式为 PVC/Docker volume claim name。
- `ProjectServiceImpl` 只保存 `SandboxPersistentStorage` 抽象，不接触 OpenSandbox `Volume/PVC` SDK 类型。
- OpenSandbox `Volume/PVC` 只能在 `control-plane-opensandbox` adapter 内生成。
- 不在 control-plane 里手写 Kubernetes、Docker 或 OpenSandbox HTTP 来管理持久卷。
- `.agent-state` 位于 `<workspacePath>/.agent-state`，必须跟 workspace 进入同一个持久化边界。
