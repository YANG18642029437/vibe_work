## Why

当前 control-plane 只支持创建、查询和启动项目 runtime，缺少项目删除能力。项目删除如果只移除数据库元数据，会遗留 fake workspace 目录或 OpenSandbox 持久化卷，导致本地磁盘、PVC/volume claim 和后续同名项目恢复语义混乱。

## What Changes

- 新增项目删除能力，对外提供 `DELETE /projects/{projectId}`。
- 删除项目时先按现有 sandbox binding 清理运行态 sandbox，再根据持久化存储类型清理项目 workspace：
  - `local_path`：删除 `persistentStorageKey` 指向的 fake workspace 目录。
  - `pvc`：仅在 OpenSandbox 官方 SDK/API 明确支持删除对应持久化存储时清理；K8s 版删除 sandbox 不会自动删除 PVC，当前不允许降级为手写 K8s/PVC 删除。
- 删除完成后移除项目相关 control-plane 持久化记录，包括 project、agent session、sandbox binding 和 runtime restore config。
- 删除接口应具备幂等语义：不存在的项目返回统一的 not found；已删除 runtime 或已缺失的持久化资源不阻塞项目元数据清理，但需要保留可诊断错误。
- Web 项目管理页增加项目删除入口，并在删除成功后刷新项目列表。

## Capabilities

### New Capabilities

- `project-deletion`: 项目删除 API、运行态清理、fake workspace 删除、OpenSandbox/K8s PVC 受限清理语义和前端删除入口。

### Modified Capabilities

- 无。当前分支尚无 OpenSpec 稳定规格，项目删除作为新能力引入。

## Impact

- Control-plane API：新增 `DELETE /projects/{projectId}`。
- Control-plane service：新增项目删除编排，涉及 `ProjectService`、`ProjectBizService`、`ProjectController`、`ProjectServiceImpl`。
- Sandbox 抽象：需要扩展持久化存储删除能力，fake 模式删除本地目录；OpenSandbox 模式只能通过官方 SDK/抽象删除 PVC/volume claim。已确认 K8s 版删除 sandbox 不会同时删除 PVC，若 SDK 不提供独立删除能力，则返回明确失败并保留绑定记录，不手写 OpenSandbox HTTP 或 K8s/PVC 调用。
- 数据持久化：删除 `vw_projects`、`vw_agent_sessions`、`vw_sandbox_bindings`、`vw_sandbox_runtime_configs` 中与项目相关的记录。
- Web：项目列表卡片或菜单增加删除动作和确认态。
- 测试：新增 control-plane 单测/MockMvc 测试覆盖 fake workspace 删除、binding/runtime config 清理；新增 Web API 和页面交互测试。
