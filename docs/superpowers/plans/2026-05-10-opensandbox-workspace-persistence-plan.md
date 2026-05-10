# OpenSandbox Workspace Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让真实 OpenSandbox sandbox 创建时挂载项目级持久 workspace，Docker runtime 使用 named volume，Kubernetes runtime 使用 PVC。

**Architecture:** `ProjectServiceImpl` 继续只传 `workspacePath`。`control-plane-opensandbox` 在 adapter 层根据 `projectId` 和配置生成 OpenSandbox SDK `Volume/PVC`，并在 `Sandbox.builder()` 上挂载。配置在 `vibe-work.sandbox.docker-opensandbox` 与 `vibe-work.sandbox.kubernetes-opensandbox` 下保持同形。

**Tech Stack:** Java 21、Spring Boot configuration properties、OpenSandbox JVM SDK 1.0.10、JUnit 5、Maven。

---

## Files

- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Modify: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/config/SandboxRuntimePropertiesTest.java`
- Modify: `apps/control-plane/control-plane-opensandbox/pom.xml`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/OpenSandboxProperties.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
- Create: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`
- Modify: `docs/modules/control-plane/ARCHITECTURE.md`
- Modify: `docs/modules/control-plane/FLOWS.md`
- Modify: `docs/modules/control-plane/TASKS.md`

## Tasks

- [ ] **Step 1: Write failing configuration tests**

Add tests to `SandboxRuntimePropertiesTest` that bind:

```text
vibe-work.sandbox.docker-opensandbox.workspace-persistence-enabled=true
vibe-work.sandbox.docker-opensandbox.workspace-volume-claim-prefix=vibe-work-test
vibe-work.sandbox.docker-opensandbox.workspace-volume-storage=10Gi
vibe-work.sandbox.docker-opensandbox.workspace-volume-access-modes=ReadWriteOnce,ReadWriteMany
```

Expected: `resolvedOpenSandboxConfig(DOCKER_OPEN_SANDBOX)` exposes those values.

- [ ] **Step 2: Run red test**

Run:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app test -Dtest=SandboxRuntimePropertiesTest
```

Expected: compilation or assertion failure because workspace persistence fields do not exist.

- [ ] **Step 3: Implement configuration fields**

Add workspace persistence fields, getters, setters, and merge behavior to `OpenSandboxConfig`. Wire defaults in `application.yml` for Docker and Kubernetes modes.

- [ ] **Step 4: Run configuration tests green**

Run the same `SandboxRuntimePropertiesTest` command.

Expected: test passes.

- [ ] **Step 5: Write failing OpenSandbox adapter tests**

Create `AbstractOpenSandboxGatewayTest` in `control-plane-opensandbox` covering:

1. enabled persistence creates one PVC volume mounted at `/workspace/projects/ws-1`;
2. disabled persistence returns no volume;
3. `project_ABC_123` becomes a DNS-label-compatible claim name.

- [ ] **Step 6: Run adapter red test**

Run:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-opensandbox test -Dtest=AbstractOpenSandboxGatewayTest
```

Expected: compilation failure because adapter volume helper does not exist.

- [ ] **Step 7: Implement adapter volume mapping**

In `OpenSandboxProperties`, carry workspace persistence settings. In `AbstractOpenSandboxGateway`, build `Volume.builder().pvc(PVC.builder()...)` when persistence is enabled and `workspacePath` is present, then pass it to `Sandbox.builder().volumes(...)`.

- [ ] **Step 8: Run adapter tests green**

Run the adapter test command again.

Expected: test passes.

- [ ] **Step 9: Update module docs**

Update control-plane architecture, flow, and task history docs to state:

- workspace persistence is translated in `control-plane-opensandbox`;
- Docker/K8s share OpenSandbox `pvc` volume semantics;
- `.agent-state` stays inside workspace.

- [ ] **Step 10: Run full verification**

Run:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
git diff --check -- apps/control-plane docs/modules/control-plane docs/superpowers/specs/2026-05-10-opensandbox-workspace-persistence-design.md docs/superpowers/plans/2026-05-10-opensandbox-workspace-persistence-plan.md
```

Expected: Maven exits 0 and `git diff --check` exits 0.
