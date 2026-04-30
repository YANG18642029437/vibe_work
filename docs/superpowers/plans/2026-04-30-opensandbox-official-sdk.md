# OpenSandbox 官方 SDK 接入 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 Java control-plane 的 OpenSandbox 接入从手写 REST client 替换为官方 `com.alibaba.opensandbox:sandbox` SDK，并保持现有 agent session 业务边界稳定。

**Architecture:** 保留 `OpenSandboxClient` 作为 control-plane 的 OpenSandbox 领域适配层，内部改用官方 `ConnectionConfig`、`Sandbox`、`SandboxManager`。OpenSandbox sandbox 创建成功的定义从 lifecycle `Running` 提升为 `agent-bridge /healthz` 可访问。

**Tech Stack:** Java 21, Spring Boot 3.5, Maven, JUnit 5, OpenSandbox JVM SDK 1.0.9

---

### Task 1: 引入官方 SDK 依赖

**Files:**
- Modify: `apps/control-plane-java/control-plane-app/pom.xml`

- [ ] **Step 1: 先加依赖声明**

```xml
<dependency>
    <groupId>com.alibaba.opensandbox</groupId>
    <artifactId>sandbox</artifactId>
    <version>1.0.9</version>
</dependency>
```

- [ ] **Step 2: 运行 Maven 解析依赖**

Run:

```bash
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

Expected:

- Maven 能拉到 `com.alibaba.opensandbox:sandbox:1.0.9`
- 如果失败，错误应是代码编译问题，不应是依赖不存在

### Task 2: 先写 `OpenSandboxClient` 的失败测试

**Files:**
- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/OpenSandboxClientTest.java`

- [ ] **Step 1: 把测试目标改成 SDK 行为**

新增/改造测试断言，让测试覆盖：

```java
assertEquals("opensandbox-secret", apiKeyHeader.get());
assertEquals("vibe-work/agent-bridge:local", created.imageOrEntrypointHint());
assertEquals("Running", created.status().state());
assertEquals("http://127.0.0.1:30123/proxy/8787", endpoint.url());
assertEquals("1", endpoint.headers().get("X-Forwarded-Test"));
assertEquals("/healthz", lastHealthPath.get());
```

并让 stub server 提供：

- `POST /v1/sandboxes`
- `GET /v1/sandboxes/{id}`
- `GET /v1/sandboxes/{id}/endpoints/8000`
- `GET /v1/sandboxes/{id}/endpoints/8001`
- `GET /v1/sandboxes/{id}/endpoints/8787`
- `GET /proxy/8787/healthz`

- [ ] **Step 2: 运行单测，确认先失败**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java -- --tests OpenSandboxClientTest
```

Expected:

- FAIL
- 失败原因应来自 SDK 尚未接入或现有手写 client 行为不匹配新测试

### Task 3: 用官方 SDK 重写 `OpenSandboxClient`

**Files:**
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/OpenSandboxClient.java`

- [ ] **Step 1: 最小实现 `ConnectionConfig` 构建**

核心实现应类似：

```java
ConnectionConfig.Builder builder = ConnectionConfig.builder()
    .domain(properties.getOpenSandboxBaseUrl())
    .requestTimeout(Duration.ofMillis(Math.max(1000, properties.getAgentSessionTimeoutMs())))
    .useServerProxy(properties.isOpenSandboxUseServerProxy());
if (properties.getOpenSandboxApiKey() != null && !properties.getOpenSandboxApiKey().isBlank()) {
    builder.apiKey(properties.getOpenSandboxApiKey().trim());
}
ConnectionConfig connectionConfig = builder.build();
```

- [ ] **Step 2: 最小实现 create sandbox**

核心实现应类似：

```java
try (Sandbox sandbox = Sandbox.builder()
    .connectionConfig(connectionConfig())
    .image(input.imageUri())
    .entrypoint(input.entrypoint())
    .env(input.env())
    .metadata(input.metadata())
    .resource(input.resourceLimits())
    .timeout(Duration.ofSeconds(Math.max(60, input.timeoutSeconds())))
    .healthCheck(sbx -> checkBridgeHealth(sbx, bridgePort))
    .build()) {
    SandboxInfo info = toSandboxInfo(sandbox.getInfo(), input.entrypoint());
    SandboxEndpoint endpoint = toEndpoint(sandbox.getEndpoint(bridgePort));
    return new CreatedSandbox(info, endpoint);
}
```

注意：如果不想在 `createSandbox` 里返回 endpoint，也至少要在内部确保 health check 已通过。

- [ ] **Step 3: 最小实现 get sandbox / get endpoint**

核心实现应类似：

```java
try (SandboxManager manager = SandboxManager.builder()
    .connectionConfig(connectionConfig())
    .build()) {
    return toSandboxInfo(manager.getSandboxInfo(sandboxId), List.of());
}
```

以及：

```java
try (Sandbox sandbox = Sandbox.connector()
    .sandboxId(sandboxId)
    .connectionConfig(connectionConfig())
    .skipHealthCheck(true)
    .build()) {
    return toEndpoint(sandbox.getEndpoint(port));
}
```

- [ ] **Step 4: 统一异常映射**

把 SDK 异常映射成：

```java
throw new AppException("OPEN_SANDBOX_ERROR", message, 502);
```

404 场景映射为：

```java
throw new AppException("OPEN_SANDBOX_NOT_FOUND", message, 404);
```

- [ ] **Step 5: 运行目标测试，确认转绿**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java -- --tests OpenSandboxClientTest
```

Expected:

- PASS

### Task 4: 清理 `AgentSessionServiceImpl` 的旧轮询逻辑

**Files:**
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/AgentSessionServiceImpl.java`
- Modify: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/service/impl/AgentSessionServiceImplTest.java`

- [ ] **Step 1: 先写或改失败测试**

在 `AgentSessionServiceImplTest` 中补充 OpenSandbox 分支断言，重点验证：

```java
verify(openSandboxClient).createSandbox(any());
verify(openSandboxClient).getEndpoint(eq("sbx_1"), eq(8787), eq(true));
```

并确保测试不再依赖 service 内部 `waitUntilSandboxReady(...)` 的轮询行为。

- [ ] **Step 2: 运行测试确认先失败**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java -- --tests AgentSessionServiceImplTest
```

Expected:

- FAIL，原因是断言还未满足或旧实现还在调用轮询路径

- [ ] **Step 3: 删除旧轮询并接新 client 语义**

目标是让 `createOpenSandboxBinding(...)` 只保留：

```java
OpenSandboxClient.SandboxInfo created = openSandboxClient.createSandbox(...);
OpenSandboxClient.SandboxEndpoint endpoint = openSandboxClient.getEndpoint(...);
```

删除：

- `waitUntilSandboxReady(...)`
- 对 lifecycle `Running` 的本地轮询

- [ ] **Step 4: 运行测试确认转绿**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java -- --tests AgentSessionServiceImplTest
```

Expected:

- PASS

### Task 5: 全量验证与文档收尾

**Files:**
- Modify: `docs/AI_CONTEXT.md`
- Add: `docs/summaries/2026-04-30-opensandbox-official-sdk-summary.md`
- Add: `docs/handover/2026-04-30-opensandbox-official-sdk-handover.md`

- [ ] **Step 1: 跑 Java 全量测试**

Run:

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

Expected:

- PASS

- [ ] **Step 2: 跑 Java 构建**

Run:

```bash
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

Expected:

- PASS

- [ ] **Step 3: 更新 AI 上下文与总结**

需要写清楚：

- 已切换到官方 SDK
- 版本号 `1.0.9`
- 当前 readiness 定义改成 bridge `/healthz`
- 剩余未验证项是否还包括真实 OpenSandbox smoke

- [ ] **Step 4: 提交并推送**

Run:

```bash
git add apps/control-plane-java docs
git commit -m "refactor: adopt opensandbox official sdk"
git push origin codex/open-sandbox-replacement
```
