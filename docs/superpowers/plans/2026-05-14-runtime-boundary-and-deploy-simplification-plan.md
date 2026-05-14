# Runtime Boundary And Deploy Simplification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the runtime-boundary redesign so control-plane manages projects/sandboxes/restore configs, agent-dialog owns sessions/runtime state, and local/preprod startup becomes easier to reason about.

**Architecture:** Keep `apps/web` as one project for this phase. Replace control-plane session ownership with a `/runtime` launch API, persist restore configs in `vw_sandbox_runtime_configs`, store current sandbox config under `.agent-state/runtime-configs`, and synchronize back to control-plane only through a batch callback/manual sync path. Move provider-specific env derivation into agent-dialog.

**Tech Stack:** Java 21 + Spring Boot + MyBatis Plus + Flyway, TypeScript + Fastify + Vitest, React + Vite + TanStack Query, shell scripts for env/runbook workflows.

---

## Scope Check

This spec touches several subsystems, but the implementation is still one coherent boundary migration: the Web runtime entry, control-plane runtime model, agent-dialog runtime state, and deployment docs all depend on the same `/runtime` and restore-config contract. The tasks below are ordered so each task can be tested and committed independently.

## File Structure

Control-plane persistence and runtime API:

- Create `apps/control-plane/control-plane-app/src/main/resources/db/migration/V7__sandbox_runtime_configs.sql`
- Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SandboxRuntimeConfig.java`
- Create `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SandboxRuntimeConfigMapper.java`
- Create `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/AgentDialogEventBatchRequest.java`
- Create `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/ProjectRuntimeView.java`
- Modify `apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Modify `apps/control-plane/control-plane-app/src/test/resources/schema.sql`
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Modify `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

Agent-dialog runtime config and callback:

- Create `apps/agent-dialog/src/runtime-config/runtime-config-types.ts`
- Create `apps/agent-dialog/src/runtime-config/runtime-config-store.ts`
- Create `apps/agent-dialog/src/runtime-config/sandbox-local-secret.ts`
- Create `apps/agent-dialog/src/control-plane/control-plane-callback-client.ts`
- Create `apps/agent-dialog/src/routes/runtime-config-routes.ts`
- Modify `apps/agent-dialog/src/config.ts`
- Modify `apps/agent-dialog/src/server.ts`
- Modify `apps/agent-dialog/src/routes/session-routes.ts`
- Modify `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Modify `apps/agent-dialog/src/providers/claude-provider.ts`
- Create tests under `apps/agent-dialog/tests/runtime-config-store.test.ts`, `apps/agent-dialog/tests/sandbox-local-secret.test.ts`, `apps/agent-dialog/tests/runtime-config-routes.test.ts`, and update `apps/agent-dialog/tests/config.test.ts`.

Web:

- Modify `apps/web/src/lib/api/control-plane-client.ts`
- Modify `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify `apps/web/src/pages/project-workspace-page.tsx`
- Modify `apps/web/src/components/version-control/version-control-panel.tsx`
- Update related tests in `apps/web/tests/pages/project-workspace-page.test.tsx`.

Env and docs:

- Modify `scripts/with-env.sh`
- Create `scripts/dev/start-control-plane.sh`
- Modify `scripts/dev/start-agent-dialog.sh`
- Modify `scripts/dev/start-web.sh`
- Create `.env.control-plane.example`, `.env.agent-dialog.example`, `.env.web.example`
- Create `docs/runbooks/fake-local-dev.md`
- Create `docs/runbooks/sandbox-preprod-deploy.md`
- Modify `README.md` and `docs/runbooks/README.md`

---

### Task 1: Add Sandbox Runtime Config Persistence

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/resources/db/migration/V7__sandbox_runtime_configs.sql`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SandboxRuntimeConfig.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SandboxRuntimeConfigMapper.java`
- Modify: `apps/control-plane/control-plane-app/src/test/resources/schema.sql`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

- [ ] **Step 1: Add failing controller test for storing callback runtime config**

Append this test to `ProjectControllerTest`:

```java
@Test
void storesRuntimeConfigChangedEvent() throws Exception {
  ProjectCardView project = projectBizService.createProject("Runtime Config App", "", Provider.CODEX);

  mockMvc.perform(post("/internal/agent-dialog/events")
          .header("Authorization", "Bearer test-callback-token")
          .contentType(MediaType.APPLICATION_JSON)
          .content("""
              {
                "schemaVersion":1,
                "source":{
                  "projectId":"%s",
                  "sandboxId":"sbox_test",
                  "agentDialogInstanceId":"adlg_runtime_test"
                },
                "events":[{
                  "eventId":"evt_git_remote",
                  "eventType":"runtime_config_changed",
                  "occurredAt":"2026-05-14T10:00:00Z",
                  "payload":{
                    "configType":"git.remote",
                    "configData":{
                      "configKey":"origin",
                      "remoteName":"origin",
                      "remoteUrl":"https://github.com/example/repo.git"
                    },
                    "restorePolicy":"sandbox_local"
                  }
                }]
              }
              """.formatted(project.projectId())))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.accepted").value(true))
      .andExpect(jsonPath("$.results[0].eventId").value("evt_git_remote"))
      .andExpect(jsonPath("$.results[0].status").value("stored"));
}
```

- [ ] **Step 2: Run the test and verify it fails**

Run:

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=ProjectControllerTest#storesRuntimeConfigChangedEvent test
```

Expected: FAIL because `/internal/agent-dialog/events` does not exist.

- [ ] **Step 3: Add Flyway migration**

Create `V7__sandbox_runtime_configs.sql`:

```sql
CREATE TABLE IF NOT EXISTS vw_sandbox_runtime_configs (
  config_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  config_type VARCHAR(64) NOT NULL,
  config_data JSONB NOT NULL,
  secret_ciphertext TEXT,
  secret_nonce VARCHAR(128),
  key_id VARCHAR(128),
  restore_policy VARCHAR(64) NOT NULL,
  source VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_vw_sandbox_runtime_configs_project_type_key
  ON vw_sandbox_runtime_configs(project_id, config_type, (config_data->>'configKey'))
  WHERE status <> 'deleted';

CREATE INDEX IF NOT EXISTS idx_vw_sandbox_runtime_configs_project_id
  ON vw_sandbox_runtime_configs(project_id);

CREATE INDEX IF NOT EXISTS idx_vw_sandbox_runtime_configs_project_status
  ON vw_sandbox_runtime_configs(project_id, status);
```

- [ ] **Step 4: Mirror schema in test resources**

Append the same `CREATE TABLE` and `CREATE INDEX` statements to `apps/control-plane/control-plane-app/src/test/resources/schema.sql`.

- [ ] **Step 5: Add entity with class and field comments**

Create `SandboxRuntimeConfig.java`:

```java
package com.vibework.controlplane.domain.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 项目级 sandbox runtime 恢复配置，用于重建 sandbox 时恢复 agent-dialog 运行能力。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_sandbox_runtime_configs")
public class SandboxRuntimeConfig {
  /** 配置记录主键。 */
  @TableId(value = "config_id", type = IdType.INPUT)
  private String configId;

  /** 所属项目 ID。 */
  @TableField("project_id")
  private String projectId;

  /** 配置类型，例如 git.remote、git.credential 或 env.var。 */
  @TableField("config_type")
  private String configType;

  /** 配置正文 JSON，包含 configKey、非敏感配置和脱敏提示。 */
  @TableField("config_data")
  private String configData;

  /** 可选的加密 secret 密文。 */
  @TableField("secret_ciphertext")
  private String secretCiphertext;

  /** 可选的 secret 加密 nonce。 */
  @TableField("secret_nonce")
  private String secretNonce;

  /** 可选的加密 key 标识。 */
  @TableField("key_id")
  private String keyId;

  /** sandbox 重建时的恢复策略。 */
  @TableField("restore_policy")
  private String restorePolicy;

  /** 配置来源，例如 agent_dialog、web 或 control_plane。 */
  @TableField("source")
  private String source;

  /** 记录状态：active、disabled 或 deleted。 */
  @TableField("status")
  private String status;

  /** 创建时间。 */
  @TableField("created_at")
  private Instant createdAt;

  /** 更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
```

- [ ] **Step 6: Add mapper**

Create `SandboxRuntimeConfigMapper.java`:

```java
package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.SandboxRuntimeConfig;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface SandboxRuntimeConfigMapper extends BaseMapper<SandboxRuntimeConfig> {
}
```

- [ ] **Step 7: Wire mapper into service constructor**

Modify `ControlPlaneBeans.projectService(...)` to accept `SandboxRuntimeConfigMapper sandboxRuntimeConfigMapper` and pass it into `ProjectServiceImpl`.

Add this import:

```java
import com.vibework.controlplane.mapper.SandboxRuntimeConfigMapper;
```

- [ ] **Step 8: Run compilation check**

Run:

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am -DskipTests compile
```

Expected: BUILD SUCCESS.

- [ ] **Step 9: Commit**

```bash
git add apps/control-plane/control-plane-app/src/main/resources/db/migration/V7__sandbox_runtime_configs.sql \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SandboxRuntimeConfig.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SandboxRuntimeConfigMapper.java \
  apps/control-plane/control-plane-app/src/test/resources/schema.sql \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java
git commit -m "feat: add sandbox runtime config persistence"
```

---

### Task 2: Add Control-Plane Runtime Launch API

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/ProjectRuntimeView.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/dto/CreateSandboxRequest.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

- [ ] **Step 1: Add failing test for `/projects/{projectId}/runtime`**

Add:

```java
@Test
void createsProjectRuntimeWithoutPersistingControlPlaneSessionFact() throws Exception {
  ProjectCardView project = projectBizService.createProject("Runtime App", "", Provider.CODEX);

  mockMvc.perform(post("/projects/{projectId}/runtime", project.projectId())
          .contentType(MediaType.APPLICATION_JSON)
          .content("""
              {"browserClientId":"browser_test"}
              """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.data.project.projectId").value(project.projectId()))
      .andExpect(jsonPath("$.data.sandbox.sandboxStatus").value("ready"))
      .andExpect(jsonPath("$.data.sandbox.agentDialogPublicBaseUrl").value("http://127.0.0.1:8787"))
      .andExpect(jsonPath("$.data.runtimeAccess.authMode").value("none"));
}
```

- [ ] **Step 2: Run test and verify it fails**

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=ProjectControllerTest#createsProjectRuntimeWithoutPersistingControlPlaneSessionFact test
```

Expected: FAIL with no handler for `/runtime`.

- [ ] **Step 3: Create runtime view**

Create `ProjectRuntimeView.java`:

```java
package com.vibework.controlplane.domain.vo;

import com.vibework.controlplane.domain.enums.Provider;
import java.time.Instant;

public record ProjectRuntimeView(
    ProjectView project,
    SandboxView sandbox,
    RuntimeAccessView runtimeAccess,
    RestoreConfigSyncView restoreConfigSync
) {
  public record ProjectView(String projectId, String name, Provider provider, String runnerMode, String status) {}

  public record SandboxView(
      String opensandboxId,
      String sandboxStatus,
      String workspacePath,
      String persistentStorageKind,
      String persistentStorageKey,
      String agentDialogPublicBaseUrl,
      Instant expiresAt
  ) {}

  public record RuntimeAccessView(String authMode) {}

  public record RestoreConfigSyncView(String status, int failedCount) {}
}
```

- [ ] **Step 4: Add service method**

In `ProjectService.java`, add:

```java
ProjectRuntimeView createOrGetRuntime(String projectId, CreateProjectSessionCommand command);
```

Keep `createOrGetSession(...)` for alias compatibility during this phase.

- [ ] **Step 5: Implement `createOrGetRuntime` by extracting sandbox ensure logic**

In `ProjectServiceImpl`, extract sandbox ensure from `createOrGetSession` into:

```java
private SandboxBinding ensureSandboxRuntime(Project project, String workspacePath, Instant now) {
  // Move existing inspect/create SandboxBinding code here.
}
```

Then implement:

```java
@Override
public synchronized ProjectRuntimeView createOrGetRuntime(String projectId, CreateProjectSessionCommand command) {
  Project project = requireProject(projectId);
  Instant now = clock.instant();
  String workspacePath = resolveWorkspacePath(project, command.workspacePath());
  if (provisionWorkspaceBeforeSession) {
    workspaceProvisioner.ensureWorkspaceReady(workspacePath, resolveStateRoot(project, workspacePath));
  }
  SandboxBinding binding = ensureSandboxRuntime(project, workspacePath, now);
  return toProjectRuntimeView(project, binding);
}
```

Add:

```java
private ProjectRuntimeView toProjectRuntimeView(Project project, SandboxBinding binding) {
  return new ProjectRuntimeView(
      new ProjectRuntimeView.ProjectView(project.getProjectId(), project.getName(), project.getProvider(), project.getRunnerMode(), project.getStatus()),
      new ProjectRuntimeView.SandboxView(
          binding.getOpensandboxId(),
          binding.getSandboxStatus(),
          binding.getWorkspacePath(),
          binding.getPersistentStorageKind(),
          binding.getPersistentStorageKey(),
          binding.getAgentDialogBaseUrl(),
          binding.getExpiresAt()
      ),
      new ProjectRuntimeView.RuntimeAccessView("none"),
      new ProjectRuntimeView.RestoreConfigSyncView("synced", 0)
  );
}
```

- [ ] **Step 6: Add controller endpoint and alias**

In `ProjectController`:

```java
@PostMapping("/projects/{projectId}/runtime")
ResultData<ProjectRuntimeView> createRuntime(
    @PathVariable String projectId,
    @RequestBody CreateProjectSessionRequest request
) {
  ProjectRuntimeView result = projectBizService.createOrGetRuntime(
      projectId,
      request.browserClientId(),
      request.workspacePath()
  );
  return ResultData.success(result);
}
```

Keep `/session` endpoint but delegate to existing compatibility method until Web migration is complete.

- [ ] **Step 7: Remove agent session metadata from OpenSandbox metadata**

Update `CreateSandboxRequest` to remove `agentSessionId` or allow it to be null. Update `metadataFor` in `AbstractOpenSandboxGateway`:

```java
private Map<String, String> metadataFor(CreateSandboxRequest request) {
  return Map.of(
      "projectId", request.projectId(),
      "provider", request.provider().name().toLowerCase(Locale.ROOT),
      "runnerMode", request.runnerMode()
  );
}
```

- [ ] **Step 8: Run control-plane tests**

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=ProjectControllerTest test
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/ProjectRuntimeView.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java \
  apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/dto/CreateSandboxRequest.java \
  apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java \
  apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java
git commit -m "feat: launch project runtime without session ownership"
```

---

### Task 3: Add Agent-Dialog Bootstrap And Runtime Config Store

**Files:**
- Create: `apps/agent-dialog/src/runtime-config/runtime-config-types.ts`
- Create: `apps/agent-dialog/src/runtime-config/runtime-config-store.ts`
- Create: `apps/agent-dialog/src/runtime-config/sandbox-local-secret.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/runtime-config-store.test.ts`
- Test: `apps/agent-dialog/tests/sandbox-local-secret.test.ts`

- [ ] **Step 1: Add failing tests for local runtime config persistence**

Create `runtime-config-store.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { RuntimeConfigStore } from "../src/runtime-config/runtime-config-store";

describe("RuntimeConfigStore", () => {
  it("writes safe runtime config and index entry", async () => {
    const root = await mkdtemp(join(tmpdir(), "runtime-config-"));
    try {
      const store = new RuntimeConfigStore(join(root, ".agent-state"));
      await store.upsert({
        configType: "git.remote",
        configData: {
          configKey: "origin",
          remoteName: "origin",
          remoteUrl: "https://github.com/example/repo.git"
        },
        restorePolicy: "sandbox_local",
        sync: { status: "unsynced" }
      });

      const configs = await store.list();
      expect(configs).toHaveLength(1);
      expect(configs[0]?.configData.configKey).toBe("origin");
      expect(configs[0]?.sync.status).toBe("unsynced");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 2: Add failing tests for sandbox-local encryption**

Create `sandbox-local-secret.test.ts`:

```ts
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "../src/runtime-config/sandbox-local-secret";

describe("sandbox-local secret", () => {
  it("encrypts and decrypts with local key material", async () => {
    const root = await mkdtemp(join(tmpdir(), "runtime-secret-"));
    try {
      const encrypted = await encryptSecret(join(root, ".agent-state"), "ghp_secret");
      expect(encrypted.secretCiphertext).not.toContain("ghp_secret");
      const plaintext = await decryptSecret(join(root, ".agent-state"), encrypted);
      expect(plaintext).toBe("ghp_secret");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
```

- [ ] **Step 3: Run tests and verify they fail**

```bash
pnpm --dir apps/agent-dialog test runtime-config-store.test.ts sandbox-local-secret.test.ts
```

Expected: FAIL because modules do not exist.

- [ ] **Step 4: Add runtime config types**

Create `runtime-config-types.ts`:

```ts
export type RuntimeConfigSyncStatus = "synced" | "unsynced" | "failed" | "disabled";

export interface RuntimeConfigRecord {
  configId?: string;
  configType: string;
  configData: Record<string, unknown> & { configKey: string };
  restorePolicy: "sandbox_local" | "inject_on_sandbox_create" | "disabled";
  secret?: SandboxLocalSecret;
  sync: {
    status: RuntimeConfigSyncStatus;
    lastSyncedAt?: string;
    lastSyncError?: string;
  };
  updatedAt?: string;
}

export interface SandboxLocalSecret {
  secretEncoding: "sandbox-local-v1";
  secretCiphertext: string;
  secretNonce: string;
  keyId: "sandbox-local";
  secretHint?: string;
}
```

- [ ] **Step 5: Add encryption helper**

Create `sandbox-local-secret.ts` using Node `crypto` AES-256-GCM:

```ts
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { join } from "node:path";
import type { SandboxLocalSecret } from "./runtime-config-types";

const KEY_FILE = "runtime-config.local.key";

export async function encryptSecret(stateRoot: string, plaintext: string): Promise<SandboxLocalSecret> {
  const key = await readOrCreateKey(stateRoot);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    secretEncoding: "sandbox-local-v1",
    secretCiphertext: Buffer.concat([ciphertext, tag]).toString("base64"),
    secretNonce: nonce.toString("base64"),
    keyId: "sandbox-local",
    secretHint: toSecretHint(plaintext)
  };
}

export async function decryptSecret(stateRoot: string, secret: SandboxLocalSecret): Promise<string> {
  const key = await readOrCreateKey(stateRoot);
  const payload = Buffer.from(secret.secretCiphertext, "base64");
  const nonce = Buffer.from(secret.secretNonce, "base64");
  const ciphertext = payload.subarray(0, payload.length - 16);
  const tag = payload.subarray(payload.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

async function readOrCreateKey(stateRoot: string): Promise<Buffer> {
  const keysDir = join(stateRoot, "runtime-configs", "keys");
  const keyPath = join(keysDir, KEY_FILE);
  try {
    return Buffer.from(await readFile(keyPath, "utf8"), "base64");
  } catch {
    await mkdir(keysDir, { recursive: true });
    const key = randomBytes(32);
    await writeFile(keyPath, key.toString("base64"), { mode: 0o600 });
    return key;
  }
}

function toSecretHint(secret: string): string {
  return `****${secret.slice(-4)}`;
}
```

- [ ] **Step 6: Add runtime config store**

Create `runtime-config-store.ts`:

```ts
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RuntimeConfigRecord } from "./runtime-config-types";

export class RuntimeConfigStore {
  constructor(private readonly stateRoot: string) {}

  async list(): Promise<RuntimeConfigRecord[]> {
    const index = await this.readIndex();
    return index.configs;
  }

  async upsert(record: RuntimeConfigRecord): Promise<RuntimeConfigRecord> {
    const now = new Date().toISOString();
    const next = { ...record, updatedAt: record.updatedAt ?? now };
    const index = await this.readIndex();
    const filtered = index.configs.filter(
      (item) => item.configType !== next.configType || item.configData.configKey !== next.configData.configKey
    );
    await this.writeIndex({ schemaVersion: 1, configs: [...filtered, next] });
    await this.writeRecord(next);
    return next;
  }

  private async readIndex(): Promise<{ schemaVersion: 1; configs: RuntimeConfigRecord[] }> {
    try {
      return JSON.parse(await readFile(this.indexPath(), "utf8"));
    } catch {
      return { schemaVersion: 1, configs: [] };
    }
  }

  private async writeIndex(index: { schemaVersion: 1; configs: RuntimeConfigRecord[] }) {
    await mkdir(this.baseDir(), { recursive: true });
    await atomicWrite(this.indexPath(), JSON.stringify(index, null, 2));
  }

  private async writeRecord(record: RuntimeConfigRecord) {
    const sensitive = !!record.secret;
    const dir = join(this.baseDir(), sensitive ? "secrets" : "safe");
    await mkdir(dir, { recursive: true });
    const name = `${record.configType}.${record.configData.configKey}.${sensitive ? "secret" : "json"}`;
    await atomicWrite(join(dir, name), JSON.stringify(record, null, 2));
  }

  private baseDir() {
    return join(this.stateRoot, "runtime-configs");
  }

  private indexPath() {
    return join(this.baseDir(), "index.json");
  }
}

async function atomicWrite(path: string, content: string) {
  const tmp = `${path}.tmp`;
  await writeFile(tmp, content);
  await rename(tmp, path);
}
```

- [ ] **Step 7: Run agent-dialog tests**

```bash
pnpm --dir apps/agent-dialog test runtime-config-store.test.ts sandbox-local-secret.test.ts
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/agent-dialog/src/runtime-config apps/agent-dialog/tests/runtime-config-store.test.ts apps/agent-dialog/tests/sandbox-local-secret.test.ts
git commit -m "feat: add agent dialog runtime config store"
```

---

### Task 4: Add Callback API And Manual Sync

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/AgentDialogEventBatchRequest.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Create: `apps/agent-dialog/src/control-plane/control-plane-callback-client.ts`
- Create: `apps/agent-dialog/src/routes/runtime-config-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Test: `apps/agent-dialog/tests/runtime-config-routes.test.ts`

- [ ] **Step 1: Add control-plane DTO**

Create `AgentDialogEventBatchRequest.java`:

```java
package com.vibework.controlplane.domain.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public record AgentDialogEventBatchRequest(
    int schemaVersion,
    Source source,
    List<Event> events
) {
  public record Source(String projectId, String sandboxId, String agentDialogInstanceId) {}

  public record Event(
      String eventId,
      String eventType,
      Instant occurredAt,
      Map<String, Object> payload
  ) {}
}
```

- [ ] **Step 2: Add callback controller method**

In `ProjectController`, add:

```java
@PostMapping("/internal/agent-dialog/events")
ResultData<Map<String, Object>> receiveAgentDialogEvents(
    @RequestHeader(value = "Authorization", required = false) String authorization,
    @RequestBody AgentDialogEventBatchRequest request
) {
  return ResultData.success(projectBizService.receiveAgentDialogEvents(authorization, request));
}
```

Add imports for `RequestHeader`, `Map`, and DTO.

- [ ] **Step 3: Add service method that upserts runtime configs**

In `ProjectService`, add:

```java
Map<String, Object> receiveAgentDialogEvents(String authorization, AgentDialogEventBatchRequest request);
```

Implement in `ProjectServiceImpl`:

```java
@Override
public synchronized Map<String, Object> receiveAgentDialogEvents(String authorization, AgentDialogEventBatchRequest request) {
  requireProject(request.source().projectId());
  List<Map<String, String>> results = request.events().stream()
      .map(event -> storeAgentDialogEvent(request.source().projectId(), event))
      .toList();
  boolean accepted = results.stream().allMatch(result -> "stored".equals(result.get("status")));
  return Map.of("accepted", accepted, "results", results);
}
```

Add helper:

```java
private Map<String, String> storeAgentDialogEvent(String projectId, AgentDialogEventBatchRequest.Event event) {
  if (!"runtime_config_changed".equals(event.eventType())) {
    return Map.of("eventId", event.eventId(), "status", "ignored");
  }
  Map<String, Object> payload = event.payload();
  String configType = String.valueOf(payload.get("configType"));
  Object configData = payload.get("configData");
  String restorePolicy = String.valueOf(payload.getOrDefault("restorePolicy", "sandbox_local"));
  Instant now = clock.instant();
  SandboxRuntimeConfig config = new SandboxRuntimeConfig(
      Ids.newId("cfg"),
      projectId,
      configType,
      toJson(configData),
      null,
      null,
      null,
      restorePolicy,
      "agent_dialog",
      "active",
      now,
      now
  );
  upsertSandboxRuntimeConfig(config);
  return Map.of("eventId", event.eventId(), "status", "stored");
}
```

Add a static local mapper for `toJson`:

```java
private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

private String toJson(Object value) {
  try {
    return OBJECT_MAPPER.writeValueAsString(value);
  } catch (JsonProcessingException error) {
    throw new IllegalArgumentException("INVALID_CONFIG_DATA", error);
  }
}
```

- [ ] **Step 4: Add failing agent-dialog route test**

Create `runtime-config-routes.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildServer } from "../src/server";

describe("runtime config routes", () => {
  it("lists runtime configs for a session", async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: "GET",
      url: "/v1/sessions/adlg_missing/runtime-configs"
    });
    expect(response.statusCode).toBe(404);
    await app.close();
  });
});
```

- [ ] **Step 5: Add callback client**

Create `control-plane-callback-client.ts`:

```ts
export interface ControlPlaneCallbackConfig {
  callbackUrl?: string;
  callbackToken?: string;
  timeoutMs: number;
}

export class ControlPlaneCallbackClient {
  constructor(private readonly config: ControlPlaneCallbackConfig) {}

  enabled() {
    return !!this.config.callbackUrl && !!this.config.callbackToken;
  }

  async send(events: unknown) {
    if (!this.enabled()) {
      return { accepted: false, disabled: true };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await fetch(this.config.callbackUrl!, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.config.callbackToken}`
        },
        body: JSON.stringify(events),
        signal: controller.signal
      });
      if (!response.ok) {
        return { accepted: false, status: response.status, message: await response.text() };
      }
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
}
```

- [ ] **Step 6: Add runtime config routes**

Create `runtime-config-routes.ts`:

```ts
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { RuntimeConfigStore } from "../runtime-config/runtime-config-store";
import type { SessionSupervisor } from "../sessions/session-supervisor";

const paramsSchema = z.object({ sessionId: z.string().min(1) });

export async function registerRuntimeConfigRoutes(app: FastifyInstance, options: { supervisor: SessionSupervisor }) {
  app.get("/v1/sessions/:sessionId/runtime-configs", async (request, reply) => {
    const params = paramsSchema.parse(request.params);
    try {
      const process = options.supervisor.requireProcess(params.sessionId);
      const store = new RuntimeConfigStore(process.view.stateRoot);
      return { sessionId: params.sessionId, configs: await store.list() };
    } catch (error) {
      const message = error instanceof Error ? error.message : "runtime config list failed";
      return reply.code(message === "SESSION_NOT_FOUND" ? 404 : 400).send({ error: { code: message, message } });
    }
  });
}
```

- [ ] **Step 7: Register routes**

In `server.ts`:

```ts
import { registerRuntimeConfigRoutes } from "./routes/runtime-config-routes";
```

Then after session routes:

```ts
await registerRuntimeConfigRoutes(app, { supervisor });
```

- [ ] **Step 8: Run tests**

```bash
pnpm --dir apps/agent-dialog test runtime-config-routes.test.ts
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=ProjectControllerTest#storesRuntimeConfigChangedEvent test
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/AgentDialogEventBatchRequest.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java \
  apps/agent-dialog/src/control-plane/control-plane-callback-client.ts \
  apps/agent-dialog/src/routes/runtime-config-routes.ts \
  apps/agent-dialog/src/server.ts \
  apps/agent-dialog/tests/runtime-config-routes.test.ts
git commit -m "feat: sync runtime configs through callback events"
```

---

### Task 5: Move Provider Env Derivation Into Agent-Dialog

**Files:**
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`
- Modify: `apps/agent-dialog/src/config.ts`
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`
- Modify: `apps/agent-dialog/src/providers/claude-provider.ts`
- Test: `apps/agent-dialog/tests/config.test.ts`

- [ ] **Step 1: Add failing control-plane test for env boundary**

In `AbstractOpenSandboxGatewayTest`, assert sandbox env does not include provider private variables and does include `VIBE_WORK_LLM_GATEWAY_*`.

Use this expected assertion where env is exposed in the existing test helper:

```java
assertFalse(env.containsKey("OPENAI_BASE_URL"));
assertFalse(env.containsKey("OPENAI_API_KEY"));
assertFalse(env.containsKey("VIBE_WORK_ANTHROPIC_BASE_URL"));
assertEquals("true", env.get("VIBE_WORK_LLM_GATEWAY_ENABLED"));
```

- [ ] **Step 2: Run test and verify it fails**

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-opensandbox -Dtest=AbstractOpenSandboxGatewayTest test
```

Expected: FAIL because current gateway injects provider private env.

- [ ] **Step 3: Update OpenSandbox env injection**

In `agentDialogEnv()` remove:

```java
putIfPresent(env, "OPENAI_API_KEY", properties.openaiApiKey());
putIfPresent(env, "OPENAI_BASE_URL", openaiBaseUrl);
putIfPresent(env, "OPENAI_API_BASE_URL", openaiBaseUrl);
putIfPresent(env, "CODEX_OPENAI_BASE_URL", resolveCodexBaseUrl(openaiBaseUrl));
putIfPresent(env, "VIBE_WORK_ANTHROPIC_BASE_URL", stripTrailingOpenAiVersion(openaiBaseUrl));
putIfPresent(env, "VIBE_WORK_ANTHROPIC_AUTH_TOKEN", properties.openaiApiKey());
```

Keep only:

```java
if (openaiBaseUrl != null && !openaiBaseUrl.isBlank()
    && properties.openaiApiKey() != null && !properties.openaiApiKey().isBlank()) {
  env.put("VIBE_WORK_LLM_GATEWAY_ENABLED", "true");
  env.put("VIBE_WORK_LLM_GATEWAY_BASE_URL", openaiBaseUrl);
  env.put("VIBE_WORK_LLM_GATEWAY_API_KEY", properties.openaiApiKey());
}
```

- [ ] **Step 4: Add agent-dialog config helper**

In `config.ts`, add:

```ts
export function deriveProviderEnv(config: AgentDialogGatewayConfig): Record<string, string> {
  if (!config.enabled || !config.baseUrl || !config.apiKey) {
    return {};
  }
  const baseUrl = stripTrailingSlash(config.baseUrl);
  return {
    OPENAI_BASE_URL: baseUrl,
    OPENAI_API_BASE_URL: baseUrl,
    CODEX_OPENAI_BASE_URL: resolveCodexBaseUrl(baseUrl),
    OPENAI_API_KEY: config.apiKey,
    VIBE_WORK_ANTHROPIC_BASE_URL: stripTrailingOpenAiVersion(baseUrl),
    VIBE_WORK_ANTHROPIC_AUTH_TOKEN: config.apiKey,
    ...(config.anthropicDefaultModel ? { VIBE_WORK_ANTHROPIC_DEFAULT_MODEL: config.anthropicDefaultModel } : {})
  };
}
```

Add small helpers copied from the Java semantics:

```ts
function stripTrailingSlash(value: string) {
  return value.endsWith("/") ? value.slice(0, -1) : value;
}

function stripTrailingOpenAiVersion(value: string) {
  return value.endsWith("/v1") ? value.slice(0, -3) : value;
}

function resolveCodexBaseUrl(value: string) {
  return value;
}
```

- [ ] **Step 5: Use derived env in providers**

Update `provider-registry.ts` to derive provider env once:

```ts
const providerEnv = deriveProviderEnv(options.gateway ?? { enabled: false, timeoutMs: 60000, models: [] });
```

Pass `providerEnv` to each real provider constructor:

```ts
return new CodexAppServerProvider({
  gateway: options.gateway,
  env: providerEnv
});
```

```ts
return new ClaudeProvider({
  gateway: options.gateway,
  env: providerEnv
});
```

Where `codex-app-server-provider.ts` and `claude-provider.ts` build child-process env, merge:

```ts
env: {
  ...process.env,
  ...this.env
}
```

- [ ] **Step 6: Add config tests**

In `config.test.ts`:

```ts
it("derives provider env from unified gateway config", () => {
  const env = deriveProviderEnv({
    enabled: true,
    baseUrl: "http://gateway.test/v1",
    apiKey: "sk-test",
    timeoutMs: 60000,
    models: []
  });
  expect(env.OPENAI_BASE_URL).toBe("http://gateway.test/v1");
  expect(env.OPENAI_API_KEY).toBe("sk-test");
  expect(env.VIBE_WORK_ANTHROPIC_BASE_URL).toBe("http://gateway.test");
  expect(env.VIBE_WORK_ANTHROPIC_AUTH_TOKEN).toBe("sk-test");
});
```

- [ ] **Step 7: Run tests**

```bash
pnpm --dir apps/agent-dialog test config.test.ts
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-opensandbox -Dtest=AbstractOpenSandboxGatewayTest test
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java \
  apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java \
  apps/agent-dialog/src/config.ts \
  apps/agent-dialog/src/providers \
  apps/agent-dialog/tests/config.test.ts
git commit -m "feat: derive provider env inside agent dialog"
```

---

### Task 6: Migrate Web To Runtime API And Agent-Dialog Runtime Configs

**Files:**
- Modify: `apps/web/src/lib/api/control-plane-client.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Modify: `apps/web/src/components/version-control/version-control-panel.tsx`
- Test: `apps/web/tests/pages/project-workspace-page.test.tsx`

- [ ] **Step 1: Add failing Web test expectation**

In `project-workspace-page.test.tsx`, change mocked hook/data names from `sessionQuery` to `runtimeQuery` only after the hook API is updated. Add an assertion that preview still refreshes through the preview query.

Expected failing condition before implementation: TypeScript cannot find `runtimeQuery`.

- [ ] **Step 2: Add ProjectRuntimeView client**

In `control-plane-client.ts`, add:

```ts
export interface ProjectRuntimeView {
  project: {
    projectId: string
    name: string
    provider: Provider
    runnerMode: string
    status: string
  }
  sandbox: ProjectSessionView["sandbox"]
  runtimeAccess: ProjectSessionView["runtimeAccess"]
  restoreConfigSync: {
    status: string
    failedCount: number
  }
}

export async function createProjectRuntime(
  projectId: string,
  input: { browserClientId: string; workspacePath?: string },
): Promise<ProjectRuntimeView> {
  return request<ProjectRuntimeView>(`/projects/${projectId}/runtime`, {
    method: "POST",
    body: JSON.stringify(input),
  })
}
```

Keep `createProjectSession` for compatibility until callers are removed.

- [ ] **Step 3: Rename hook query to runtimeQuery**

In `use-project-workspace-session.ts`, import `createProjectRuntime` and replace:

```ts
const sessionQuery = useQuery({
  queryKey: ["project-runtime", projectId, browserClientId],
  queryFn: () => createProjectRuntime(projectId, { browserClientId }),
  enabled: projectId.length > 0,
  retry: false,
})
```

Return `runtimeQuery` instead of `sessionQuery`. For agent-dialog requests, use:

```ts
agentDialogBaseUrl: runtimeQuery.data!.sandbox.agentDialogPublicBaseUrl
```

Use `runtimeQuery.isSuccess` for enabling file/preview/change/history queries.

- [ ] **Step 4: Adapt page state**

In `project-workspace-page.tsx`, replace `sessionQuery` with `runtimeQuery` for bootstrap state. Keep `runtimeState = useAgentSessionStream(...)` by passing a compatibility object:

```ts
const agentDialogRuntime = runtimeQuery.data
  ? {
      ...runtimeQuery.data,
      session: runtimeState.activeSession ?? {
        agentDialogSessionId: runtimeState.sessionId,
        provider: runtimeQuery.data.project.provider,
        runnerMode: runtimeQuery.data.project.runnerMode
      }
    }
  : undefined
```

If `useAgentSessionStream` still requires `ProjectSessionView`, update that hook in this task to accept `{ sandbox, runtimeAccess, project }` and resolve the current agent-dialog session from agent-dialog metadata.

- [ ] **Step 5: Add runtime config client methods**

In `agent-dialog-client.ts`:

```ts
export interface RuntimeConfigItem {
  configType: string
  configData: Record<string, unknown> & { configKey: string }
  restorePolicy: string
  sync: {
    status: "synced" | "unsynced" | "failed" | "disabled" | string
    lastSyncedAt?: string
    lastSyncError?: string
  }
}

export async function listRuntimeConfigs(input: AgentDialogSessionRequest): Promise<{ configs: RuntimeConfigItem[] }> {
  return request(`${trimTrailingSlash(input.agentDialogBaseUrl)}/v1/sessions/${input.agentDialogSessionId}/runtime-configs`, input)
}
```

- [ ] **Step 6: Keep preview through control-plane**

Do not change:

```ts
getProjectPreview(projectId)
```

The preview query remains enabled after `runtimeQuery.isSuccess`.

- [ ] **Step 7: Run Web tests**

```bash
pnpm --dir apps/web test project-workspace-page.test.tsx
pnpm --dir apps/web typecheck
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/lib/api/control-plane-client.ts \
  apps/web/src/lib/api/agent-dialog-client.ts \
  apps/web/src/hooks/use-project-workspace-session.ts \
  apps/web/src/pages/project-workspace-page.tsx \
  apps/web/src/components/version-control/version-control-panel.tsx \
  apps/web/tests/pages/project-workspace-page.test.tsx
git commit -m "feat: launch web workspace through runtime api"
```

---

### Task 7: Split Env Loading By Service

**Files:**
- Modify: `scripts/with-env.sh`
- Create: `scripts/dev/start-control-plane.sh`
- Modify: `scripts/dev/start-agent-dialog.sh`
- Modify: `scripts/dev/start-web.sh`
- Create: `.env.control-plane.example`
- Create: `.env.agent-dialog.example`
- Create: `.env.web.example`

- [ ] **Step 1: Add env example files**

Create `.env.control-plane.example`:

```env
CONTROL_PLANE_PORT=8080
CONTROL_PLANE_DB_URL=jdbc:postgresql://127.0.0.1:5432/vibe_work
CONTROL_PLANE_DB_USER=postgres
CONTROL_PLANE_DB_PASSWORD=REPLACE_WITH_LOCAL_DB_PASSWORD
CONTROL_PLANE_FLYWAY_ENABLED=true
CONTROL_PLANE_FLYWAY_VALIDATE_ON_MIGRATE=true
CONTROL_PLANE_FLYWAY_IGNORE_MIGRATION_PATTERNS=*:missing
VIBE_WORK_SANDBOX_MODE=fakeSandbox
VIBE_WORK_FAKE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
VIBE_WORK_FAKE_PREVIEW_PORT=0
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081
OPEN_SANDBOX_API_KEY=
OPEN_SANDBOX_USE_SERVER_PROXY=false
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh
OPEN_SANDBOX_CODEX_SANDBOX_MODE=danger-full-access
OPEN_SANDBOX_RESOURCE_CPU=1000m
OPEN_SANDBOX_RESOURCE_MEMORY=1Gi
AGENT_DIALOG_IMAGE=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
AGENT_DIALOG_PORT=8787
AGENT_DIALOG_TOKEN=
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=http://127.0.0.1:31317
VIBE_WORK_LLM_GATEWAY_API_KEY=REPLACE_WITH_GATEWAY_KEY
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
VIBE_WORK_LLM_GATEWAY_MODELS_JSON='[{"id":"gpt-5.5","label":"GPT-5.5","provider":"codex","runnerMode":"codex_app_server"}]'
```

Create `.env.agent-dialog.example`:

```env
AGENT_DIALOG_HOST=0.0.0.0
AGENT_DIALOG_PORT=8787
AGENT_DIALOG_TOKEN=
AGENT_DIALOG_ACTIVE_RUN_TIMEOUT_MS=0
ACR_REGISTRY=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com
ACR_USERNAME=yang18642029437
ACR_PASSWORD=REPLACE_WITH_LOCAL_ACR_PASSWORD
ACR_NAMESPACE=yangyongxiang
AGENT_DIALOG_IMAGE_REPOSITORY=agent-dialog
VIBE_WORK_CLAUDE_SOURCE_CONFIG_DIR=/Users/yangyongxiang/.claude
```

Create `.env.web.example`:

```env
WEB_HOST=127.0.0.1
WEB_PORT=5173
VITE_CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080
VITE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects
```

- [ ] **Step 2: Update with-env service selector**

At the top of `scripts/with-env.sh`, parse optional service:

```bash
SERVICE_NAME=""
if [[ "${1:-}" == "control-plane" || "${1:-}" == "agent-dialog" || "${1:-}" == "web" ]]; then
  SERVICE_NAME="$1"
  shift
fi
```

Replace `.env` path selection with:

```bash
ENV_FILE="${ROOT_DIR}/.env"
if [[ -n "${SERVICE_NAME}" ]]; then
  ENV_FILE="${ROOT_DIR}/.env.${SERVICE_NAME}"
fi
if [[ ! -f "${ENV_FILE}" && -n "${SERVICE_NAME}" && -f "${ROOT_DIR}/.env" ]]; then
  ENV_FILE="${ROOT_DIR}/.env"
fi
```

Then source `${ENV_FILE}` instead of `${ROOT_DIR}/.env`.

- [ ] **Step 3: Add control-plane start script**

Create `scripts/dev/start-control-plane.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

exec bash "${ROOT_DIR}/scripts/with-env.sh" control-plane \
  mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run "$@"
```

- [ ] **Step 4: Update existing start scripts**

In `start-agent-dialog.sh`:

```bash
exec bash "${ROOT_DIR}/scripts/with-env.sh" agent-dialog pnpm --dir apps/agent-dialog dev "$@"
```

In `start-web.sh`:

```bash
exec bash "${ROOT_DIR}/scripts/with-env.sh" web bash -lc '
  export VITE_AGENT_DIALOG_BASE_URL="${VITE_AGENT_DIALOG_BASE_URL:-http://127.0.0.1:${AGENT_DIALOG_PORT:-8787}}"
  exec pnpm --dir apps/web dev --host "${WEB_HOST:-127.0.0.1}" --port "${WEB_PORT:-5173}" "$@"
' start-web "$@"
```

- [ ] **Step 5: Make script executable**

```bash
chmod +x scripts/dev/start-control-plane.sh
```

- [ ] **Step 6: Smoke env loading**

```bash
bash ./scripts/with-env.sh control-plane bash -lc 'echo "$CONTROL_PLANE_PORT"'
bash ./scripts/with-env.sh agent-dialog bash -lc 'echo "$AGENT_DIALOG_PORT"'
bash ./scripts/with-env.sh web bash -lc 'echo "$WEB_PORT"'
```

Expected: each command prints the value from its service env file when present, or root `.env` fallback during transition.

- [ ] **Step 7: Commit**

```bash
git add scripts/with-env.sh scripts/dev/start-control-plane.sh scripts/dev/start-agent-dialog.sh scripts/dev/start-web.sh \
  .env.control-plane.example .env.agent-dialog.example .env.web.example
git commit -m "chore: split env loading by service"
```

---

### Task 8: Add Runbooks And Final Verification

**Files:**
- Create: `docs/runbooks/fake-local-dev.md`
- Create: `docs/runbooks/sandbox-preprod-deploy.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`

- [ ] **Step 1: Add fake local dev runbook**

Create `docs/runbooks/fake-local-dev.md`:

```markdown
# Fake 本地调试 Runbook

## 目标

本机启动 agent-dialog、control-plane 和 Web，不依赖 OpenSandbox/K8s。

## 前置

1. 复制 `.env.control-plane.example` 为 `.env.control-plane`。
2. 复制 `.env.agent-dialog.example` 为 `.env.agent-dialog`。
3. 复制 `.env.web.example` 为 `.env.web`。
4. 确认 `.env.control-plane` 中 `VIBE_WORK_SANDBOX_MODE=fakeSandbox`。

## 启动

终端 A：

```bash
./scripts/dev/start-agent-dialog.sh
```

终端 B：

```bash
./scripts/dev/start-control-plane.sh
```

终端 C：

```bash
./scripts/dev/start-web.sh
```

## 验收

1. 打开 `http://127.0.0.1:5173`。
2. 创建 Codex fake 项目。
3. 打开工作台。
4. 发送消息并确认 SSE 返回。
5. 打开版本控制页并确认 Git status 可读取。
6. 保存 runtime config 后确认 `.agent-state/runtime-configs` 生成文件。
7. 如果 callback 不可用，确认 Web 显示未同步提示但当前 sandbox 继续可用。
```

- [ ] **Step 2: Add server01 preprod runbook**

Create `docs/runbooks/sandbox-preprod-deploy.md`:

```markdown
# server01 Sandbox 准生产部署 Runbook

## 目标

将 agent-dialog 构建为镜像并部署到 server01 的 K8s/OpenSandbox 环境。该环境与生产形态接近，但域名、证书、资源配额和高可用可先按准生产简化。

## 镜像地址

```text
crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
```

## 登录镜像仓库

```bash
set -a
source .env.agent-dialog
set +a

printf '%s' "$ACR_PASSWORD" | docker login \
  --username="$ACR_USERNAME" \
  --password-stdin \
  "$ACR_REGISTRY"
```

## 构建与推送

```bash
export AGENT_DIALOG_IMAGE="$ACR_REGISTRY/$ACR_NAMESPACE/$AGENT_DIALOG_IMAGE_REPOSITORY:preprod"
docker build -t "$AGENT_DIALOG_IMAGE" -f deploy/opensandbox/agent-dialog.Dockerfile .
docker push "$AGENT_DIALOG_IMAGE"
```

## K8s imagePullSecret

```bash
kubectl create secret docker-registry aliyun-acr-pull \
  --docker-server="$ACR_REGISTRY" \
  --docker-username="$ACR_USERNAME" \
  --docker-password="$ACR_PASSWORD"
```

## control-plane 准生产关键配置

```env
VIBE_WORK_SANDBOX_MODE=openSandbox
OPEN_SANDBOX_BASE_URL=http://server01-opensandbox:8081
AGENT_DIALOG_IMAGE=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh
AGENT_DIALOG_PORT=8787
```

## 验收

1. control-plane 可以通过 OpenSandbox 创建 sandbox。
2. sandbox 使用 ACR agent-dialog 镜像启动。
3. agent-dialog `/healthz` 可访问。
4. Web 打开项目后拿到 `agentDialogPublicBaseUrl`。
5. Web 工作台消息和 SSE 可用。
6. runtime config 写入 `.agent-state/runtime-configs`。
7. 手动同步可写入 `vw_sandbox_runtime_configs`。
8. preview 仍由 control-plane 查询 OpenSandbox endpoint。
```

- [ ] **Step 3: Update runbook index**

In `docs/runbooks/README.md`, add rows:

```markdown
| `fake-local-dev.md` | 当前可执行 | 三服务本地 fake runtime 调试入口 |
| `sandbox-preprod-deploy.md` | 当前可执行 | server01 K8s/OpenSandbox 准生产部署入口 |
```

- [ ] **Step 4: Update README**

Add both runbooks and the new plan to the current content list near existing runbook entries.

- [ ] **Step 5: Run full verification**

```bash
bash ./scripts/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: all commands pass.

- [ ] **Step 6: Commit**

```bash
git add docs/runbooks/fake-local-dev.md docs/runbooks/sandbox-preprod-deploy.md docs/runbooks/README.md README.md
git commit -m "docs: add runtime deployment runbooks"
```

---

## Self-Review Notes

Spec coverage:

- control-plane exits agent session ownership: Task 2.
- `/runtime` launch API: Task 2 and Task 6.
- `vw_sandbox_runtime_configs`: Task 1 and Task 4.
- `.agent-state/runtime-configs` with sandbox-local encryption: Task 3.
- batch callback and manual sync base: Task 4.
- LLM gateway env boundary: Task 5.
- env split: Task 7.
- fake and server01 runbooks: Task 8.

Plan constraints checked:

- No task relies on Web splitting or workbench-in-sandbox.
- Preview stays on control-plane.
- `VIBE_WORK_FAKE_SANDBOX` remains legacy and is not in new env examples.
- `VIBE_WORK_JAVA_HOME` is not added to service env examples.
- `configData` maps to database `config_data`; no `config_data_json` column is introduced.
