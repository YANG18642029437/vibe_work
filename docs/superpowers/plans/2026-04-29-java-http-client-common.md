# Java HTTP 调用公共工具类抽离 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 抽离 Java HTTP 调用公共工具类，并让控制面业务代码复用该能力。

**Architecture:** 在 `control-plane-common` 提供 `HttpClientSupport`，在 `control-plane-app` 业务层调用。

**Tech Stack:** Java 21、Spring Boot 3、JDK HttpClient。

---

## File Structure

- Create: `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/support/HttpClientSupport.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/AiPlanningSupport.java`
- Create: `docs/summaries/2026-04-29-java-http-client-common-summary.md`
- Modify: `docs/superpowers/plans/README.md`
- Modify: `docs/summaries/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Modify: `README.md`

### Task 1: 公共工具类实现

- [x] 新增 `HttpClientSupport`，封装 `postJson`。
- [x] 统一默认连接超时与请求超时兜底逻辑。

### Task 2: 业务调用迁移

- [x] 迁移 `AiPlanningSupport#sendRemoteRequest` 到工具类调用。
- [x] 保留原有错误解析与回退逻辑。

### Task 3: 验证与留痕

- [x] 运行 Java 测试与构建：

```bash
cd apps/control-plane-java
mvn -pl control-plane-app -am test
mvn -pl control-plane-app -am -DskipTests package
```

- [x] 更新 summary / README 索引 / handover。
- [x] 提交并 push 当前分支。
