# Java Control Plane 架构

## 定位

本主题合并 Java control-plane 迁移、多模块架构、配置集中管理、MyBatis-Plus SQL 规范、公共 HTTP 工具和移除 TypeScript control-plane 的历史。

## 模块结构

`apps/control-plane-java` 使用 Java 21 + Spring Boot + Maven 多模块：

- `control-plane-app`：Spring Boot 启动、controller 和 API 聚合。
- `control-plane-common`：通用配置、异常、工具。
- `control-plane-postgres-mybatis`：PostgreSQL + MyBatis-Plus 数据访问。
- `control-plane-redis`：Redis 集成模块。
- `control-plane-sandbox-core`：sandbox 领域服务与接口。
- `control-plane-k8s`：K8s 适配实现。

## 数据与 SQL 约束

- 简单 CRUD 可使用 MyBatis-Plus BaseMapper / Wrapper。
- 复杂 SQL 必须放在 `resources/mapper/*.xml`。
- 复杂 SQL 包括多条件动态拼接、多表/子查询、窗口/聚合、`limit/order` 组合等。
- Java 代码里不要堆砌复杂 SQL 字符串。

## 配置约定

- 本地开发优先加载根目录 `.env`。
- 常用命令通过 `scripts/with-env.sh` 进入。
- 密钥、Token、API key 不进仓库。
- AI provider key 长期只进入 `apps/pi-agent` 环境变量；Java 只保留 `PI_AGENT_BASE_URL` 和 fallback 配置。

## HTTP 与 AI 边界

- Java 已抽出公共 HTTP 工具 `HttpClientSupport`。
- Java 早期曾直接接 OpenAI-compatible provider，但长期方向已经改为调用独立 `apps/pi-agent`。
- `PiAgentPlanningClient` 是 Java 到 pi-agent 的边界。
- Java control-plane 负责领域编排、账本、sandbox、conversation events，不负责复杂 prompt/provider/runtime/session。
- OpenSandbox 生命周期接入已改为官方 JVM SDK `com.alibaba.opensandbox:sandbox`，`OpenSandboxClient` 只保留本项目领域适配层，不再手写 lifecycle REST。
- 由于 Spring Boot 依赖管理会把 `kotlinx.serialization` 压低到 `1.6.3`，当前必须显式钉住 `kotlinx-serialization-json-jvm` 与 `kotlinx-serialization-core-jvm` 的 `1.9.0`，否则官方 SDK 运行时会出现 `AbstractMethodError`。

## 历史状态

- 早期 `apps/control-plane` TypeScript 后端已移除。
- 当前后端主链路统一为 `apps/control-plane-java`。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-29-java-control-plane-migration-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-java-control-plane-migration.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-java-multi-module-architecture-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-java-multi-module-architecture.md`
- `docs/archive/2026-04/summaries/2026-04-29-java-multi-module-architecture-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-java-ai-provider-integration-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-java-ai-provider-integration.md`
- `docs/archive/2026-04/summaries/2026-04-29-java-ai-provider-integration-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-env-centralization-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-env-centralization.md`
- `docs/archive/2026-04/summaries/2026-04-29-env-centralization-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-mybatis-plus-sql-convention-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-mybatis-plus-sql-convention.md`
- `docs/archive/2026-04/summaries/2026-04-29-mybatis-plus-sql-convention-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-java-http-client-common-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-java-http-client-common.md`
- `docs/archive/2026-04/summaries/2026-04-29-java-http-client-common-summary.md`
- `docs/archive/2026-04/summaries/2026-04-29-remove-ts-control-plane-summary.md`
