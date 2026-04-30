# OpenSandbox 官方 SDK 接入总结

日期：2026-04-30

## 本阶段目标

把 Java control-plane 的 OpenSandbox 接入从手写 REST client 切换到官方 JVM SDK，并移除 service 层对 lifecycle `Running` 的额外轮询，改成信任 SDK 自己的 readiness。

## 已完成

1. `control-plane-app` 已接入官方 Maven 依赖：
   - `com.alibaba.opensandbox:sandbox:1.0.9`
2. 为避免 Spring Boot BOM 把运行时降级，显式钉住：
   - `org.jetbrains.kotlinx:kotlinx-serialization-json-jvm:1.9.0`
   - `org.jetbrains.kotlinx:kotlinx-serialization-core-jvm:1.9.0`
3. [OpenSandboxClient.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/OpenSandboxClient.java) 已完全改为官方 SDK：
   - `ConnectionConfig`
   - `Sandbox.builder()`
   - `SandboxManager`
   - `Sandbox.connector()`
4. `OpenSandboxClient` readiness 已升级为 `agent-bridge /healthz`：
   - 不再只看 lifecycle state
   - sandbox 创建成功意味着 bridge 实际可访问
5. [AgentSessionServiceImpl.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/AgentSessionServiceImpl.java) 已删除旧的 `waitUntilSandboxReady(...)`
6. 新增 OpenSandbox 分支单测，验证 service 不再额外轮询 lifecycle API。

## 调试结论

这轮实现中最关键的问题不是业务逻辑，而是依赖管理冲突：

1. OpenSandbox 官方 `sandbox` / `sandbox-api` 1.0.9 发布时依赖的是 `kotlinx.serialization 1.9.0`
2. Spring Boot 依赖管理默认把它压到了 `1.6.3`
3. 结果在运行官方 SDK 解析 `Endpoint` 时触发：

```text
AbstractMethodError: Endpoint$$serializer ... typeParametersSerializers()
```

根因确认后，采用的最小修复是显式钉版本到 `1.9.0`，问题消失。

## 验证记录

已执行：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

结果：

- `control-plane-java`：22 tests 通过

重点验证：

1. `OpenSandboxClientTest`
   - 官方 SDK create 路径通过
   - 会访问 bridge `/healthz`
   - endpoint 解析与 `use_server_proxy=true` 正常
2. `AgentSessionServiceImplTest`
   - OpenSandbox 分支不再调用 `getSandbox()` 轮询

## 当前影响

1. Java 侧的 OpenSandbox lifecycle/endpoint 获取已不再自己拼 REST。
2. service 层现在默认信任官方 SDK 的 ready 结果。
3. 如果未来继续接 OpenSandbox files / commands / metrics，优先沿用同一套官方 SDK，不要回退到手写 API。

## 剩余建议

1. 补一轮真实 OpenSandbox server smoke，验证：
   - `OPEN_SANDBOX_ENABLED=true`
   - sandbox create
   - bridge session create
   - SSE `complete`
2. Web 主界面继续切换到 `agent session` 新链路。
