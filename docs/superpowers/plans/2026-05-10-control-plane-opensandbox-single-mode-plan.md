# Control-plane OpenSandbox Single Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 取消 control-plane 内 `dockerOpenSandbox` / `kubernetesOpenSandbox` 的真实模式分叉，统一为 `openSandbox`。

**Architecture:** `SandboxMode` 只保留 `FAKE_SANDBOX` 和 `OPEN_SANDBOX`，旧 wire value 映射为兼容别名。Spring wiring 只在 fake 与 OpenSandbox 之间选择 gateway，真实 OpenSandbox 只使用 `OpenSandboxGateway`。

**Tech Stack:** Java 21、Spring Boot configuration properties、OpenSandbox JVM SDK、JUnit 5、Maven。

---

## Files

- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/enums/SandboxMode.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Modify: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/config/SandboxRuntimePropertiesTest.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`
- Delete: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/DockerOpenSandboxGateway.java`
- Delete: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/KubernetesOpenSandboxGateway.java`
- Delete: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/DockerOpenSandboxProperties.java`
- Delete: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/KubernetesOpenSandboxProperties.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`
- Modify: `README.md`
- Modify: `docs/modules/control-plane/README.md`
- Modify: `docs/modules/control-plane/FLOWS.md`
- Modify: `docs/modules/control-plane/TASKS.md`

## Tasks

- [x] **Step 1: Update tests for single OpenSandbox mode**

`SandboxRuntimePropertiesTest` should expect `openSandbox` and legacy aliases to resolve to `OPEN_SANDBOX`. OpenSandbox config binding should use `vibe-work.sandbox.opensandbox.*`.

- [x] **Step 2: Implement single mode enum and config merge**

`SandboxMode.fromWireValue` maps `openSandbox`, `dockerOpenSandbox`, and `kubernetesOpenSandbox` to `OPEN_SANDBOX`. `resolvedOpenSandboxConfig` merges root legacy `vibe-work.opensandbox` first and current `sandbox.opensandbox` last.

- [x] **Step 3: Replace gateway wiring**

`ControlPlaneBeans` returns `OpenSandboxGateway` for all non-fake modes.

- [x] **Step 4: Delete split gateway wrappers**

Remove Docker/Kubernetes gateway and property wrapper classes.

- [x] **Step 5: Update docs**

Current docs should say `fakeSandbox` / `openSandbox`; old Docker/K8s wording remains only as historical background.

- [x] **Step 6: Verify**

Run `mvn -f apps/control-plane/pom.xml test` and `git diff --check`.
