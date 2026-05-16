# Sandbox 持久化存储 Key 落库实施计划

## 步骤

1. 数据库增加 `persistent_storage_kind` 和 `persistent_storage_key` 字段。
2. `SandboxInstance` 增加 `persistentStorage` 运行时返回值。
3. fake sandbox 创建时返回 `local_path` 和 workspace 绝对路径。
4. OpenSandbox 创建时返回 `pvc` 和现有 claim name。
5. control-plane 创建或重建 sandbox 后写入 binding。
6. `ProjectSessionView.sandbox` 返回持久化存储字段。
7. 补充 fake session API 测试，确认字段写入和返回。

## 验收

1. fake session 创建后，API 返回 `persistentStorageKind=local_path`。
2. fake session 创建后，`persistentStorageKey` 等于 `workspacePath`。
3. OpenSandbox workspace volume 的 claim name 生成逻辑保持不变。
4. control-plane 测试通过。
