## ADDED Requirements

### Requirement: 项目删除 API

系统 SHALL 提供按项目 ID 删除单个项目的 API，并返回统一的成功或 not-found 响应。

#### Scenario: 删除存在的项目

- **WHEN** 客户端请求 `DELETE /projects/{projectId}`，且项目存在
- **THEN** 系统删除该项目并返回成功响应

#### Scenario: 删除不存在的项目

- **WHEN** 客户端请求 `DELETE /projects/{projectId}`，但项目不存在
- **THEN** 系统返回既有的项目 not-found 错误结构

### Requirement: fake workspace 清理

当被删除项目存在 sandbox binding，且 `persistentStorageKind=local_path` 时，系统 SHALL 删除 `persistentStorageKey` 标识的本地目录。

#### Scenario: 删除 fake workspace 目录

- **WHEN** 项目存在 `persistentStorageKind=local_path`，且 `persistentStorageKey` 指向一个存在的 workspace 目录
- **THEN** 删除项目时先移除该目录，再移除项目 metadata

#### Scenario: fake workspace 目录已不存在

- **WHEN** 项目存在 `persistentStorageKind=local_path`，但该目录已经不存在
- **THEN** 删除项目继续执行，并移除项目 metadata

### Requirement: sandbox 持久化存储清理

当被删除项目存在 sandbox binding，且 `persistentStorageKind=pvc` 时，系统 SHALL 将 PVC 删除视为独立的持久化存储清理步骤，不能把它当作删除 sandbox runtime 的副作用。

#### Scenario: 删除 sandbox 持久化存储

- **WHEN** 项目存在 `persistentStorageKind=pvc`、`persistentStorageKey`，并且 OpenSandbox 官方 SDK/API 明确支持删除该持久化存储
- **THEN** 删除项目时调用 sandbox/OpenSandbox storage cleanup 路径清理该 key

#### Scenario: 持久化存储清理不受支持

- **WHEN** 项目运行在 Kubernetes PVC 存储上，且 sandbox backend 只能删除 sandbox runtime
- **THEN** 删除项目返回失败，并保留 control-plane binding metadata，使该资源仍可追踪和后续处理

#### Scenario: 删除 sandbox 不代表 PVC 已删除

- **WHEN** 项目删除流程调用 Kubernetes-backed sandbox 的 runtime delete 路径
- **THEN** 系统不得假定 PVC 已经被删除
- **AND** 系统不得在独立官方持久化存储清理成功或资源已确认不存在前移除项目 metadata

### Requirement: metadata 删除前先清理 runtime

系统 SHALL 在删除项目 metadata 前尝试停止项目 sandbox runtime。

#### Scenario: 停止活跃 sandbox

- **WHEN** 项目存在 sandbox binding，且 sandbox id 非空
- **THEN** 删除项目时先调用 sandbox runtime delete 路径，再删除数据库记录

#### Scenario: sandbox 已经不存在

- **WHEN** sandbox runtime 已经过期，或已经在 control-plane 外部被删除
- **THEN** 项目删除流程继续进入持久化存储清理步骤

### Requirement: control-plane metadata 清理

系统 SHALL 在 runtime 和 storage 清理完成后，删除项目相关的 control-plane 记录。

#### Scenario: 删除关联记录

- **WHEN** 项目删除成功
- **THEN** 删除该项目 ID 关联的 project、agent sessions、sandbox bindings 和 sandbox runtime configs 记录

#### Scenario: 清理失败时保留 metadata

- **WHEN** runtime 或持久化存储清理发生非幂等失败
- **THEN** 项目 metadata 和 binding 记录保持可用，以便重试和诊断

### Requirement: Web 删除入口

Web 项目列表 SHALL 提供明确的项目删除动作，包含确认交互和删除后的列表刷新。

#### Scenario: 确认并删除项目

- **WHEN** 用户在项目列表确认删除一个项目
- **THEN** Web 调用项目删除 API，并在成功后刷新项目列表

#### Scenario: 删除失败

- **WHEN** 项目删除 API 返回错误
- **THEN** Web 保留该项目可见，并向用户展示失败信息
