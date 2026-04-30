# OpenSandbox 官方 SDK 接入设计

日期：2026-04-30

## 背景

当前 `apps/control-plane-java` 里的 OpenSandbox 接入位于 [OpenSandboxClient.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/OpenSandboxClient.java)，实现方式是手写 REST 请求：

- `POST /v1/sandboxes`
- `GET /v1/sandboxes/{id}`
- `GET /v1/sandboxes/{id}/endpoints/{port}`

这条链路已经能支撑 `project -> agent session -> sandbox -> agent-bridge` 的本地设计，但它没有复用 OpenSandbox 官方 SDK 对连接配置、异常映射、生命周期模型、server proxy、endpoint 解析和后续 files / commands / metrics 能力的统一抽象。

用户要求是：全面使用官方 SDK。

根据 OpenSandbox 官方仓库与 Maven Central，当前 JVM SDK 坐标为：

- `com.alibaba.opensandbox:sandbox`
- 最新发布版：`1.0.9`

官方 SDK 源码目录在 `sdks/sandbox/kotlin`，对 Java/Kotlin 都开放，核心入口包括：

- `ConnectionConfig`
- `Sandbox`
- `SandboxManager`

## 目标

1. Java control-plane 的 OpenSandbox 调用全部改为官方 SDK。
2. 保持现有 `AgentSessionServiceImpl` 的领域接口尽量稳定，不把 SDK 细节扩散到 controller / service 层。
3. OpenSandbox sandbox readiness 从“只看 lifecycle state Running”提升为“agent-bridge `/healthz` 可访问”。
4. 保持当前 `agent session` 数据库存储结构不变，不新增 transcript / message / event 表。

## 非目标

1. 本轮不改 Web UI。
2. 本轮不接入 OpenSandbox files / commands / metrics 到业务主链路。
3. 本轮不删除 `OpenSandboxClient` 这个 Java 侧领域边界。
4. 本轮不处理 transcript 持久化。

## 方案对比

### 方案 A：保留 `OpenSandboxClient`，内部改为官方 SDK

优点：

- 对 `AgentSessionServiceImpl` 改动最小。
- 以后如果再引入 files / commands / renew / kill，可以继续沿用同一边界。
- 更容易渐进替换和测试。

缺点：

- `OpenSandboxClient` 会从“手写 REST client”转为“SDK 适配层”，语义会比现在稍厚。

### 方案 B：在 service 层直接使用官方 SDK

优点：

- 少一层包装。

缺点：

- SDK 类型会泄漏到领域服务。
- 后续如果要换实现或加统一错误码，改动会扩散。

### 方案 C：直接使用 SDK 内部低层 generated API

优点：

- 最接近原始 REST 语义。

缺点：

- 依赖 SDK 的内部/低层结构，不如 `Sandbox` / `SandboxManager` 稳定。
- 放弃了官方 SDK 在 readiness、异常映射、endpoint 处理上的高层价值。

## 结论

采用方案 A。

保留 `OpenSandboxClient` 作为 control-plane 的 OpenSandbox 领域边界，但内部完全基于官方 SDK 重写。这样“对业务层保持稳定，对 OpenSandbox 细节全面官方化”。

## 详细设计

## 1. 依赖接入

在 Java Maven 模块中引入：

```xml
<dependency>
  <groupId>com.alibaba.opensandbox</groupId>
  <artifactId>sandbox</artifactId>
  <version>1.0.9</version>
</dependency>
```

放在 `control-plane-app` 模块即可，因为当前只有这里直接需要 OpenSandbox。

## 2. `OpenSandboxClient` 的新职责

`OpenSandboxClient` 不再负责自己拼接 URL 和 header，而是负责：

1. 根据 `VibeWorkProperties` 构建官方 `ConnectionConfig`
2. 创建官方 `Sandbox` / `SandboxManager`
3. 把 SDK 返回对象转换为现有 Java 领域 record：
   - `SandboxInfo`
   - `SandboxStatus`
   - `SandboxEndpoint`
4. 把 SDK 异常统一映射为现有 `AppException`

这样 `AgentSessionServiceImpl` 仍然只看本项目自己的 `OpenSandboxClient` 返回类型。

## 3. create sandbox 逻辑

当前 create 之后，Java 会自己轮询 `GET /v1/sandboxes/{id}`，直到 `Running`。

替换后，create 逻辑改成：

1. `OpenSandboxClient.createSandbox(...)` 调用官方 `Sandbox.builder()`
2. 设置：
   - `image`
   - `entrypoint`
   - `env`
   - `metadata`
   - `resource`
   - `timeout`
   - `connectionConfig`
3. 增加自定义 `healthCheck`

### 自定义 health check

因为我们不是只要“sandbox runtime 就绪”，而是要“`agent-bridge` 端口可用”，所以 `healthCheck` 改为：

1. 使用 `sandbox.getEndpoint(agentBridgePort)` 获取 bridge 入口
2. 请求 `http://<endpoint>/healthz`
3. 只有返回成功才视为 sandbox ready

这样 create 成功就意味着：

- OpenSandbox sandbox 已经起来
- `agent-bridge` 已经可用

因此 `AgentSessionServiceImpl` 里的 `waitUntilSandboxReady(...)` 可以删除。

## 4. get sandbox / get endpoint 逻辑

### get sandbox

改为通过 `SandboxManager.getSandboxInfo(sandboxId)` 获取。

### get endpoint

优先使用创建时拿到的 `Sandbox` 对象调用：

- `sandbox.getEndpoint(port)`

如果未来是“只知道 sandboxId 的场景”，则通过 `Sandbox.connector()` 或 `SandboxManager` 补连。

## 5. connection config 规则

`ConnectionConfig` 统一使用官方能力构建：

- `domain`：直接使用 `OPEN_SANDBOX_BASE_URL`
- `apiKey`：使用 `OPEN_SANDBOX_API_KEY`
- `useServerProxy`：使用 `OPEN_SANDBOX_USE_SERVER_PROXY`
- `requestTimeout`：映射 `agentSessionTimeoutMs`

不再自己手动拼：

- `/v1`
- `OPEN-SANDBOX-API-KEY` header

这些交给官方 SDK。

## 6. 错误处理

`OpenSandboxClient` 需要把官方 SDK 异常转换到当前 control-plane 错误体系：

- 找不到 sandbox：`OPEN_SANDBOX_NOT_FOUND`，HTTP 404
- readiness 超时：`OPEN_SANDBOX_TIMEOUT`，HTTP 504
- 其他 SDK/网络异常：`OPEN_SANDBOX_ERROR`，HTTP 502

这样 controller 和前端不需要知道 SDK 异常模型。

## 7. 对 `AgentSessionServiceImpl` 的影响

`AgentSessionServiceImpl` 只需要做最小调整：

1. 删除旧的 `waitUntilSandboxReady(...)`
2. 继续调用 `openSandboxClient.createSandbox(...)`
3. 继续调用 `openSandboxClient.getEndpoint(...)`
4. 把本地 / OpenSandbox 分支结构保持不变

也就是说，业务编排不变，只替换底层 sandbox lifecycle 实现。

## 测试策略

## 1. 单测

重点覆盖：

1. `OpenSandboxClientTest`
   - 使用官方 SDK 后仍能正确创建 sandbox、读取状态、拿 endpoint
   - `useServerProxy` 能传到 SDK
   - `apiKey` 能通过 SDK 传到服务端
   - 自定义 `healthCheck` 会探测 `agent-bridge /healthz`

2. `AgentSessionServiceImplTest`
   - OpenSandbox 分支仍能创建 session 并持久化 metadata
   - 不再依赖 service 内部轮询

## 2. 集成验证

至少执行：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

如果时间允许，再补本地 smoke：

- `OPEN_SANDBOX_ENABLED=true`
- 真实创建 sandbox
- 创建 bridge session
- SSE 到 `complete`

## 风险与应对

## 风险 1：官方 `Sandbox.builder()` 需要更多 readiness 依赖

应对：

- 使用自定义 `healthCheck`
- 测试中显式补齐 SDK 访问的 lifecycle / endpoint / healthz 路由

## 风险 2：SDK 依赖 Kotlin 运行时

应对：

- 使用 Maven Central 正式发布版 `1.0.9`
- 通过 `control-plane-app` 单模块引入，先限制影响面

## 风险 3：`agent-bridge` readiness 与 sandbox Running 不同步

应对：

- 不再只看 sandbox state
- 改为以 `agent-bridge /healthz` 成功作为 create 成功条件

## 预期结果

完成后，Java control-plane 的 OpenSandbox 接入将具备以下特征：

1. 不再手写 OpenSandbox lifecycle REST。
2. 使用官方 JVM SDK 统一处理连接、认证、endpoint、异常。
3. 以 `agent-bridge` 健康检查为准，减少“sandbox 已 Running 但 bridge 还没 ready”的问题。
4. 对外 API 和数据库结构基本保持不变，便于继续推进 Web 改造。
