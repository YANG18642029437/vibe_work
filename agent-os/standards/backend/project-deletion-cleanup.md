# Project Deletion Cleanup

删除项目必须先清 runtime，再清持久化存储，最后删数据库元数据。

```text
sandboxGateway.delete(opensandboxId)
sandboxGateway.deletePersistentStorage(kind, key)
delete project/session/binding/runtime-config rows
```

- sandbox runtime 删除失败时，保留项目元数据并返回 `PROJECT_RUNTIME_CLEANUP_FAILED`。
- `local_path` 可以递归删除，但必须先校验：
  - `persistentStorageKey == workspacePath`
  - 路径是绝对路径
  - 路径在默认 workspace root 内
  - 路径不能等于 workspace root 本身
- `pvc` 删除当前不支持：OpenSandbox 官方 SDK 删除 sandbox 不会同时删除 K8s PVC；项目元数据必须保留并返回 `PROJECT_STORAGE_CLEANUP_UNSUPPORTED`。
- 持久化清理失败时，写入 `SandboxBinding.lastError`，不要删除项目、session 或 binding。
- 测试必须覆盖成功删除、本地路径越界、PVC 不支持清理、清理失败保留元数据。
