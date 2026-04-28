# 2026-04-29 Java Control-Plane 多模块架构设计（PostgreSQL + MyBatis-Plus / Redis / Sandbox / K8s）

## 1. 背景与目标

当前 `apps/control-plane-java` 已完成单模块 Spring Boot MVP，但用户要求后端进入长期维护形态，重点是：

1. 明确拆分基础设施模块，避免单体代码膨胀。
2. 数据持久层采用 PostgreSQL + MyBatis-Plus。
3. Redis 独立成可插拔模块。
4. Sandbox 生命周期与 K8s 调用逻辑分离，支持未来扩展非 K8s 执行器。
5. 主模块仅聚合业务 API 和编排逻辑，通过依赖引入下层模块。

## 2. 设计原则

1. **模块边界清晰**：基础设施能力（DB/Redis/K8s）与业务编排分离。
2. **接口隔离**：Sandbox 领域通过网关接口隔离 K8s 细节。
3. **最小迁移风险**：保持现有 API 路由和行为不变，先完成架构拆分再做能力扩展。
4. **可验证**：每个模块可独立编译，主模块可完成端到端运行。

## 3. 模块拆分方案

目录统一放在 `apps/control-plane-java/` 下，采用 Maven 多模块：

1. `control-plane-common`
   - 通用配置与异常：
     - `VibeWorkProperties`
     - `AppException`
     - `GlobalExceptionHandler`
     - `IdGenerator`

2. `control-plane-postgres-mybatis`
   - PostgreSQL + MyBatis-Plus 数据层：
     - Entity（`vw_projects` / `vw_tasks` / `vw_sandboxes` / `vw_deployments` / `vw_task_conversations`）
     - Mapper（MyBatis-Plus `BaseMapper`）
     - MyBatis-Plus 配置
     - Flyway migration SQL

3. `control-plane-redis`
   - Redis 基础设施层：
     - `StringRedisTemplate`/`RedisTemplate` 自动装配
     - 预留缓存服务骨架（例如 task 会话缓存）
   - 默认不强依赖业务逻辑，作为能力模块被主模块引入。

4. `control-plane-sandbox-core`
   - Sandbox 领域核心：
     - `SandboxService` 接口
     - `SandboxGateway` 接口（抽象底层执行器）
     - `SandboxServiceImpl`（生命周期、TTL GC、runtime 转发入口）

5. `control-plane-k8s`
   - K8s 适配实现：
     - `KubectlSandboxGateway`（实现 `SandboxGateway`）
     - `ProcessRunner`
   - 仅关心 K8s 与 kubectl 交互，不包含业务状态流转。

6. `control-plane-app`（主模块）
   - Spring Boot 启动类
   - Controller / Biz / ProjectTaskService / DeploymentService / TaskConversationService
   - 通过依赖引用上述模块，暴露对外 API。

## 4. 依赖关系

```text
control-plane-app
  -> control-plane-common
  -> control-plane-postgres-mybatis
  -> control-plane-redis
  -> control-plane-sandbox-core
  -> control-plane-k8s

control-plane-sandbox-core
  -> control-plane-common
  -> control-plane-postgres-mybatis

control-plane-k8s
  -> control-plane-common
  -> control-plane-postgres-mybatis
  -> control-plane-sandbox-core

control-plane-postgres-mybatis
  -> control-plane-common

control-plane-redis
  -> control-plane-common
```

## 5. 持久层迁移策略（JPA -> MyBatis-Plus）

1. 去除 JPA Repository 与 JPA 注解。
2. Entity 改为 MyBatis-Plus 注解映射（`@TableName` / `@TableId` / `@TableField`）。
3. Repository 替换为 Mapper 接口（`BaseMapper` + `LambdaQueryWrapper` 查询）。
4. 服务层保持原有方法签名，内部改为 Mapper 调用，减少上层改动。

## 6. Sandbox 与 K8s 关系决策

采用 **Sandbox Core 与 K8s Adapter 分离**：

1. Sandbox Core 管理生命周期与 TTL GC。
2. K8s Adapter 专注 Pod/Service 创建、删除、代理调用。
3. 后续可新增 DockerAdapter、RemoteRunnerAdapter，无需改动上层业务 API。

## 7. 配置约定

1. JDK 固定为 21。
2. PostgreSQL 使用本机 Docker（默认端口 `5432`）。
3. Redis 使用本机 Docker（默认端口 `6379`，如未启用不影响基础 API）。
4. 保留 `application.yml` 中 vibework 配置键，避免前后端联调改动。

## 8. 验证策略

1. 编译验证：`mvn -pl control-plane-app -am test`。
2. 打包验证：`mvn -pl control-plane-app -am package -DskipTests`。
3. 数据层验证：Flyway 自动建表 + MyBatis-Plus CRUD 自测。
4. Sandbox 链路验证：创建 sandbox -> 执行命令 -> 读文件/日志 -> 删除 sandbox。

## 9. 非目标

1. 本阶段不引入复杂认证/多租户。
2. 本阶段不引入分布式事务。
3. 本阶段不做 Redis 深度缓存策略，只完成模块化和接入骨架。
