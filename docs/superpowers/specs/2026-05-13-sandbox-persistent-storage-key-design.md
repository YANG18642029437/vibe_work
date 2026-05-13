# Sandbox 持久化存储 Key 落库设计

## 背景

当前项目的 workspace 目录由 `vw_projects.workspace_key` 推导，当前 sandbox 绑定由 `vw_sandbox_bindings.workspace_path` 记录。fake sandbox 重启后会丢失内存实例，OpenSandbox/K8s 模式下持久卷 claim name 也只存在 adapter 推导逻辑中，不利于排查“同一个项目到底绑定到哪个持久化存储”。

## 目标

1. control-plane 在数据库中保存 sandbox workspace 的持久化存储标识。
2. fake sandbox 保存本地 workspace 绝对路径。
3. OpenSandbox/K8s 保存 PVC/Docker volume 的 claim key。
4. session API 返回该标识，便于 Web 和调试工具展示。
5. 不改变 agent-dialog 对 workspace 文件和 `.agent-state` 的职责边界。

## 数据模型

在 `vw_sandbox_bindings` 增加两列：

| 字段 | 含义 |
| --- | --- |
| `persistent_storage_kind` | 存储类型，第一版为 `local_path` 或 `pvc` |
| `persistent_storage_key` | 存储 key；fake 为本地路径，OpenSandbox/K8s 为 PVC/volume claim name |

`workspace_path` 继续表示 sandbox 内或本地运行时访问路径，不替代存储 key。

## 运行流程

fake sandbox 创建时：

1. `workspacePath` 仍由 control-plane 解析。
2. `FakeSandboxGateway.create` 返回 `persistentStorage.kind=local_path`。
3. `persistentStorage.key=workspacePath`。
4. control-plane 写入 `vw_sandbox_bindings`。

OpenSandbox 创建时：

1. `AbstractOpenSandboxGateway` 按现有 `claimNameFor(projectId)` 生成 PVC/volume claim name。
2. `SandboxInstance.persistentStorage.kind=pvc`。
3. `SandboxInstance.persistentStorage.key=<claimName>`。
4. control-plane 写入 `vw_sandbox_bindings`。

## API

`ProjectSessionView.sandbox` 增加：

```json
{
  "persistentStorageKind": "local_path",
  "persistentStorageKey": "/tmp/vibe-work-web-projects/ws_xxx"
}
```

OpenSandbox/K8s 模式示例：

```json
{
  "persistentStorageKind": "pvc",
  "persistentStorageKey": "vibe-work-project-abc-123"
}
```

## 边界

1. 不在 control-plane 中读取或管理 workspace 文件内容。
2. 不新增 Kubernetes Java client；PVC 仍由 OpenSandbox SDK 的 `Volume/PVC` 抽象创建。
3. 已有历史 binding 通过 migration 回填 fake 本地路径；非 `/tmp/` 历史路径保持空值，等下一次 sandbox 重建时写入。
