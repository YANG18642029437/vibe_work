## Context

当前项目生命周期由 control-plane 管理：`ProjectController` 暴露 `/projects`、`/projects/{id}/runtime` 和兼容 session API，`ProjectServiceImpl` 编排 `Project`、`AgentSession`、`SandboxBinding`、`SandboxRuntimeConfig` 与 `SandboxGateway`。

项目创建后，sandbox binding 会记录持久化事实：

- `persistentStorageKind=local_path`：fake 模式，`persistentStorageKey` 是本地 workspace 路径。
- `persistentStorageKind=pvc`：OpenSandbox/K8s 模式，`persistentStorageKey` 是 PVC/volume claim name。

当前缺口是没有 `DELETE /projects/{projectId}`，项目元数据、fake workspace、OpenSandbox sandbox 和持久化存储无法形成一个统一删除闭环。

官方边界已经确认：OpenSandbox 的 sandbox 生命周期与 volume/PVC 生命周期分离。K8s 版删除 sandbox 只终止运行时并解绑挂载，不会自动删除 PVC；`deleteOnSandboxTermination` 对 Kubernetes PVC 无效，PVC 生命周期由集群 StorageClass reclaim policy 或独立的官方存储删除能力管理。

## Goals / Non-Goals

**Goals:**

- 提供项目删除 API 和 Web 删除入口。
- 删除项目时先停止 sandbox runtime，再清理持久化 workspace。
- fake 模式删除 `local_path` 目录。
- sandbox/OpenSandbox 模式只在官方 SDK/API 明确支持时删除 `pvc` 对应持久化存储；当前已确认 K8s 版删除 sandbox 不会同时删除 PVC。
- 删除 control-plane 中与项目相关的持久化记录。
- 用测试覆盖 fake workspace 删除、DB 清理和前端删除入口。

**Non-Goals:**

- 不引入多租户权限、回收站、软删除或批量删除。
- 不手写 OpenSandbox HTTP、K8s Client 或 Pod/PVC 适配。
- 不改变项目创建、runtime 创建、session 恢复和 preview 的现有语义。
- 不删除用户未绑定到项目的任意路径或任意 PVC。

## Decisions

### 1. 删除入口放在 control-plane 项目 API

新增 `DELETE /projects/{projectId}`，由 `ProjectController -> ProjectBizService -> ProjectService` 进入 `ProjectServiceImpl.deleteProject(projectId)`。

理由：项目、session、sandbox binding 和 runtime config 都是 control-plane 事实；Web 只负责触发删除和刷新列表，不直接接触 agent-dialog 或 OpenSandbox。

### 2. 删除依据只使用 `SandboxBinding`

删除持久化存储时只读取项目现有 `SandboxBinding`：

- 有 `opensandboxId` 时调用 `SandboxGateway.delete(opensandboxId)` 停止 runtime。
- `persistentStorageKind=local_path` 时删除 `persistentStorageKey` 指向目录。
- `persistentStorageKind=pvc` 时调用 sandbox 抽象尝试删除持久化存储；如果当前 OpenSandbox/K8s 官方能力只支持删除 sandbox，不支持独立删除 PVC，则返回受限失败并保留绑定记录。

理由：`SandboxBinding` 是 control-plane 已持久化的 runtime/storage 绑定事实；重新按 projectId 推导路径或 PVC 名称可能误删。

### 3. 新增持久化存储清理抽象，不把目录/PVC 删除塞进业务层

扩展 sandbox 层能力，例如新增：

```java
void deletePersistentStorage(SandboxPersistentStorage storage);
```

fake 实现删除本地目录；OpenSandbox 实现只使用官方 SDK 可支持的删除语义。当前官方语义显示 K8s 版删除 sandbox 不会删除 PVC，且 `deleteOnSandboxTermination` 不作用于 Kubernetes PVC。如果当前 SDK 不支持独立 PVC 删除，则不要手写 K8s/HTTP，任务应暴露为受限实现并在测试/文档中说明。

理由：删除持久化存储是 runtime 边界能力，业务层只编排，不关心具体 backend。

### 4. 删除顺序为 runtime -> storage -> DB

推荐顺序：

1. `requireProject(projectId)`，不存在返回统一 not found。
2. 查询 sandbox binding、agent sessions、runtime configs。
3. 尝试停止 sandbox runtime。
4. 尝试删除持久化存储。
5. 删除 runtime config、sandbox binding、agent session、project 记录。
6. 返回成功。

存储或 runtime 资源已不存在时视为可继续；SDK/IO 权限失败时不删除 DB 记录，避免把仍存在的外部资源变成不可追踪孤儿。

### 5. Web 删除入口使用显式确认

项目管理页在项目卡片上提供删除动作。用户确认后调用 `DELETE /projects/{projectId}`，成功后刷新项目列表。删除失败时展示错误，不从列表中乐观移除。

理由：项目删除会清理 workspace 和持久化存储，必须避免误触。

## Risks / Trade-offs

- OpenSandbox/K8s 删除 sandbox 后 PVC 不会自动删除 → 只允许使用官方 volume/PVC 删除语义或明确阻塞，不降级到手写 K8s/HTTP。
- 删除本地目录存在误删风险 → 只删除 `persistentStorageKind=local_path` 且 `persistentStorageKey` 非空的路径，并建议实现中校验路径位于配置的 workspace root 下。
- runtime 删除成功但 storage 删除失败 → 保留 DB binding，返回失败，方便重试和排查。
- storage 已被外部删除 → 视为幂等成功，继续 DB 清理。
- 前端误触风险 → 使用确认弹窗，不做静默删除。

## Migration Plan

1. 增加 API、service、sandbox storage cleanup 抽象和测试。
2. 增加 Web 删除按钮、确认交互和 API client。
3. 本地 fake 模式跑 MockMvc / Web 单测验证。
4. OpenSandbox 模式只通过官方 SDK 路径验证；K8s 版删除 sandbox 后 PVC 不会自动删除。若 SDK 不支持独立 PVC 删除，在实现中保留明确异常和文档说明，不伪造删除成功。

## Open Questions

- OpenSandbox 当前官方 SDK/API 是否存在独立删除 `PVC`/volume claim 的能力；已确认 K8s 版 sandbox termination 和 `deleteOnSandboxTermination` 不会删除 PVC。
- 项目删除失败时是否需要后续增加“重试清理”后台任务；本次 MVP 先不做。
