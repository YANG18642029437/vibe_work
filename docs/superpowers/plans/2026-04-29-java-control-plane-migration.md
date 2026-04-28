# Java 控制面迁移 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 control-plane 从 TypeScript 迁移到 Java（Spring Boot），采用 skills-hub-backend 风格拆包，并使用 PostgreSQL 落库存储。

**Architecture:** controller + biz + service + repository + entity + dto/vo + exception + k8s 组合分层；Flyway 管理数据库 schema。

**Tech Stack:** Java 17、Spring Boot 3、Spring Data JPA、Flyway、PostgreSQL、Kubernetes Java Client（或兼容 proxy 调用）、Go runtime-agent。

---

## File Structure

- Add: `apps/control-plane-java/pom.xml`
- Add: `apps/control-plane-java/src/main/java/**`
- Add: `apps/control-plane-java/src/main/resources/application.yml`
- Add: `apps/control-plane-java/src/main/resources/db/migration/V1__init_control_plane_schema.sql`
- Add: `apps/control-plane-java/src/test/java/**`
- Add: `docs/superpowers/specs/2026-04-29-java-control-plane-migration-design.md`
- Add: `docs/superpowers/plans/2026-04-29-java-control-plane-migration.md`
- Add: `docs/summaries/2026-04-29-java-control-plane-migration-summary.md`
- Modify: `README.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`

### Task 1：工程与拆包骨架

- [ ] 创建 `apps/control-plane-java` Maven 工程。
- [ ] 按 skills-hub 风格建立 `config/controller/biz/service/repository/domain/entity/dto/vo/exception/k8s/support` 包结构。
- [ ] 配置统一错误返回与健康检查接口。

### Task 2：PostgreSQL 持久化

- [ ] 配置 `spring.datasource` 与 PostgreSQL 环境变量。
- [ ] 增加 Flyway 初始迁移脚本，创建 projects/tasks/sandboxes/deployments/conversations 表。
- [ ] 实现 JPA Repository 与基础 CRUD 服务。

### Task 3：核心 API 迁移

- [ ] 迁移 Project/Task API（create/list/get/patch）。
- [ ] 迁移 sandbox API（create/get/delete + files/exec/logs 转发）。
- [ ] 迁移 run-command / ai-run 编排。
- [ ] 迁移 files/read/list、logs、preview。
- [ ] 迁移 deploy/latest/history/detail。
- [ ] 迁移 conversations 时间线。

### Task 4：K8s 与 runtime-agent 链路

- [ ] 实现 Java 版本 sandbox 创建、状态读取、删除。
- [ ] 实现 runtime-agent proxy 调用（healthz/exec/files/logs）。
- [ ] 增加必要超时与错误映射。

### Task 5：验证与文档闭环

- [ ] `cd apps/control-plane-java && mvn test`
- [ ] `cd apps/control-plane-java && mvn -DskipTests package`
- [ ] PostgreSQL 连接验证（本机 Docker）
- [ ] Docker/K8s smoke：`ai-run -> conversations -> files/read -> logs -> delete sandbox`
- [ ] 更新 README、plan/summary 索引和 handover。
- [ ] 阶段完成后 `git commit` + `git push` 当前分支。
