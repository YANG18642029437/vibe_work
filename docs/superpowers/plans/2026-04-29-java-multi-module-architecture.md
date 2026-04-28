# 2026-04-29 Java 多模块改造执行计划（PostgreSQL + MyBatis-Plus / Redis / Sandbox / K8s / Lombok）

## 1. 目标

把 `apps/control-plane-java` 从单模块改造为可长期维护的 Maven 多模块架构，并满足以下要求：

1. PostgreSQL + MyBatis-Plus 独立模块化。
2. Redis 独立模块化。
3. Sandbox 领域核心与 K8s 操作适配分离。
4. 主模块只做 API 与业务编排。
5. 统一引入 Lombok 降低样板代码。

## 2. 执行步骤

1. **重构 Maven 结构**
   - 把当前 `control-plane-java` 改为 aggregator（`packaging=pom`）。
   - 新建子模块：
     - `control-plane-common`
     - `control-plane-postgres-mybatis`
     - `control-plane-redis`
     - `control-plane-sandbox-core`
     - `control-plane-k8s`
     - `control-plane-app`

2. **统一依赖管理**
   - JDK 21。
   - MyBatis-Plus starter。
   - PostgreSQL 驱动 + Flyway。
   - Redis starter。
   - Lombok（`provided`，开启 annotation processor）。

3. **迁移数据层**
   - 实体改为 MyBatis-Plus 注解。
   - JPA Repository 替换为 Mapper 接口。
   - 服务层改为 MyBatis-Plus 查询/更新。

4. **拆分 Sandbox 与 K8s**
   - 在 `sandbox-core` 定义 `SandboxGateway` 接口与 `SandboxServiceImpl`。
   - 在 `k8s` 模块提供 `KubectlSandboxGateway` 实现。

5. **迁移主模块 API**
   - 迁移启动类、Controller、Biz、任务/部署/对话服务。
   - 保持原有路由兼容，减少前端与脚本改动。

6. **验证**
   - `mvn -pl control-plane-app -am test`
   - `mvn -pl control-plane-app -am package -DskipTests`
   - 最小链路 smoke（create project/task -> ai-run/run-command -> files/logs -> delete sandbox）

7. **文档与交付**
   - 更新 README 索引。
   - 写总结文档（模块结构、验证结果、风险与下一步）。
   - 阶段完成后 commit + push 当前分支。

## 3. 风险与应对

1. **JPA 到 MyBatis-Plus 迁移风险**
   - 风险：查询行为变化导致 API 回归。
   - 应对：保持 service 方法签名与返回结构不变，增加编译与测试验证。

2. **多模块资源加载风险**
   - 风险：Flyway migration 在 app 启动时未被识别。
   - 应对：确保 migration 放在依赖模块 classpath 下，并通过启动/测试验证。

3. **Redis 可用性风险**
   - 风险：本机 Redis 容器未启动导致连接告警。
   - 应对：Redis 模块仅作为能力注入，不让核心链路强依赖缓存成功。
