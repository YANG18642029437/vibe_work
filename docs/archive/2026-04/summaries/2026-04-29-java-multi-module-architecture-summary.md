# 2026-04-29 Java 多模块改造总结（PostgreSQL + MyBatis-Plus / Redis / Sandbox / K8s / Lombok）

## 1. 本阶段目标

按用户要求将 Java 控制面改造成长期可维护的多模块结构，并满足：

1. `PostgreSQL + MyBatis-Plus` 独立模块。
2. `Redis` 独立模块。
3. `Sandbox` 与 `K8s` 解耦（sandbox-core + k8s-adapter）。
4. 主模块只做 API 与业务编排。
5. JDK 21 + Lombok。

## 2. 完成情况

### 2.1 Maven 多模块完成

`apps/control-plane-java` 已改为 aggregator，子模块如下：

1. `control-plane-common`
2. `control-plane-postgres-mybatis`
3. `control-plane-redis`
4. `control-plane-sandbox-core`
5. `control-plane-k8s`
6. `control-plane-app`

### 2.2 PostgreSQL + MyBatis-Plus 完成

1. 去除 JPA 依赖和 JPA Repository。
2. Entity 改为 MyBatis-Plus 注解：
   - `@TableName` / `@TableId` / `@TableField`
3. 新增 Mapper：
   - `ProjectMapper`
   - `TaskMapper`
   - `SandboxMapper`
   - `DeploymentMapper`
   - `TaskConversationMapper`
4. 服务层迁移为 MyBatis-Plus 查询和更新（`LambdaQueryWrapper` + `Page`）。
5. Flyway migration 保留，启动时自动建表。

### 2.3 Redis 独立模块完成

1. 新增 `control-plane-redis` 模块。
2. 引入 `spring-boot-starter-data-redis`。
3. 新增 `TaskConversationCacheStore`（缓存能力骨架）。

### 2.4 Sandbox / K8s 解耦完成

1. `control-plane-sandbox-core` 新增 `SandboxGateway` 接口。
2. `SandboxServiceImpl` 只依赖 `SandboxGateway` + `SandboxMapper`。
3. `control-plane-k8s` 的 `KubectlSandboxGateway` 实现 `SandboxGateway`。
4. 达成 “sandbox-core 领域逻辑” 与 “k8s 适配实现” 分层。

### 2.5 Lombok 接入完成

1. 父 POM 统一管理 `lombok` 版本。
2. 各子模块引入 `lombok`（`provided`）。
3. Entity / 配置 / 部分服务类已改用 Lombok 注解减少样板代码。

## 3. 验证记录

### 3.1 编译与测试

在 `apps/control-plane-java` 下执行：

```bash
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am test
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am -DskipTests package
```

结果：

1. `test` 通过（`BUILD SUCCESS`）。
2. `package` 通过（`BUILD SUCCESS`）。

### 3.2 PostgreSQL 启动验证

```bash
docker exec postgresql17 psql -U postgres -c "CREATE DATABASE vibe_work;"
```

随后启动 Java 主服务（fat jar）：

```bash
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH DB_NAME=vibe_work DB_USERNAME=postgres DB_PASSWORD=postgres17_local_pwd java -jar control-plane-app/target/control-plane-app-0.1.0.jar
```

关键日志：

1. 成功连接 PostgreSQL。
2. Flyway 成功执行 `V1__init_control_plane_schema.sql`。
3. 服务成功监听 `8337`。

### 3.3 Docker/K8s Sandbox 链路 smoke

执行链路：

1. `GET /healthz`
2. `POST /projects`
3. `POST /projects/{id}/tasks`
4. `POST /sandboxes`
5. `POST /tasks/{id}/run-command`（写入 `/workspace/index.html`）
6. `GET /tasks/{id}/preview`
7. `GET /tasks/{id}/logs`
8. `DELETE /sandboxes/{id}`

结果：

1. sandbox 创建成功（`phase=Running`）。
2. 命令执行成功（`exitCode=0`，task `status=succeeded`）。
3. preview 返回 `ready`，HTML 内容正确。
4. logs 返回 exec 记录。
5. sandbox 删除成功。

## 4. 遇到的问题与处理

1. `spring-boot:run` 在只执行子模块时会尝试从远端仓库解析本地 sibling 模块。
2. 处理方式：使用 `mvn -pl ... -am` 做构建验证，运行阶段改为 `java -jar` 启动打包产物。

## 5. 结论

本阶段已完成用户要求的 Java 后端模块化方向：  
`PostgreSQL + MyBatis-Plus`、`Redis`、`Sandbox core`、`K8s adapter` 已拆分为独立模块并由主模块引入，且通过 JDK 21 构建和本机 Docker/K8s 链路验证。
