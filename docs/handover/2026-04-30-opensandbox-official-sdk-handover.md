# OpenSandbox 官方 SDK 接入 Handover

日期：2026-04-30  
分支：`codex/open-sandbox-replacement`

## 当前完成状态

1. Java `OpenSandboxClient` 已切换到官方 SDK：
   - `com.alibaba.opensandbox:sandbox:1.0.9`
2. `AgentSessionServiceImpl` 已删除旧的 lifecycle ready 轮询。
3. Java 单测已通过，当前 `control-plane-java` 共 22 个测试通过。

## 关键文件

1. [OpenSandboxClient.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/support/OpenSandboxClient.java)
2. [AgentSessionServiceImpl.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/AgentSessionServiceImpl.java)
3. [control-plane-app/pom.xml](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/pom.xml)
4. [OpenSandboxClientTest.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/support/OpenSandboxClientTest.java)
5. [AgentSessionServiceImplTest.java](/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/service/impl/AgentSessionServiceImplTest.java)

## 重要注意事项

1. 不能只加 `sandbox:1.0.9` 就结束。
2. 必须同时显式钉住：

```xml
<dependency>
  <groupId>org.jetbrains.kotlinx</groupId>
  <artifactId>kotlinx-serialization-json-jvm</artifactId>
  <version>1.9.0</version>
</dependency>
<dependency>
  <groupId>org.jetbrains.kotlinx</groupId>
  <artifactId>kotlinx-serialization-core-jvm</artifactId>
  <version>1.9.0</version>
</dependency>
```

否则 Spring Boot BOM 会降级到 `1.6.3`，触发官方 SDK 运行时：

```text
AbstractMethodError
```

## 已验证命令

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
```

## 下一步建议

1. 继续执行：

```bash
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

2. 如果要做真实联调，优先跑：
   - 真实 OpenSandbox server
   - `OPEN_SANDBOX_ENABLED=true`
   - 项目创建 -> agent session -> message -> SSE
3. 然后继续 Web 工作台改造，接新 `agent session` API。
