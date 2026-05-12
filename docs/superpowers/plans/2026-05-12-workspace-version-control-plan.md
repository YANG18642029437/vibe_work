# Workspace Version Control Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the workspace version-control tool: default Git initialization, remote Git metadata and encrypted credentials, sandbox-safe Git status/diff/log APIs, diff2html rendering, and AI-driven Git task entry points.

**Architecture:** `control-plane` owns durable project remote metadata and encrypted Git credentials; `agent-dialog` owns sandbox-local Git operations and `.agent-state` runtime metadata; `web` owns the tool hub, version-control page, diff2html rendering, and AI task handoff. Database never stores transient Git state such as current branch, HEAD, dirty status, or push result; those are always read from sandbox `.git`.

**Tech Stack:** Java 21, Spring Boot, MyBatis-Plus, Flyway, PostgreSQL, TypeScript, Fastify, React, Vite, Vitest, Testing Library, `diff2html`, Git CLI.

---

## Source Specs

- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`
- `docs/superpowers/specs/2026-05-12-workspace-version-control-design.md`

## File Structure

### Control-plane

- Modify `apps/control-plane/control-plane-app/src/main/resources/db/migration/V5__workspace_git_remote_credentials.sql`
  - Add project remote metadata columns.
  - Create encrypted Git credential table.
- Modify `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Project.java`
  - Add remote metadata fields with class/field comments.
- Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/GitCredential.java`
  - Stores encrypted credential metadata.
- Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/mapper/GitCredentialMapper.java`
  - MyBatis mapper.
- Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/dto/UpdateGitRemoteRequest.java`
  - Web write-only remote config request.
- Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/vo/GitRemoteConfigView.java`
  - Safe remote config response with no secret.
- Create `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/security/SecretCipher.java`
  - AES-GCM encryption/decryption wrapper.
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`
  - Add remote config methods.
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
  - Save remote metadata and encrypted credential.
  - Include remote config during sandbox/session provisioning.
- Modify `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
  - Add `GET /projects/{projectId}/git/remote`.
  - Add `PATCH /projects/{projectId}/git/remote`.
- Test `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`
  - Cover safe response, write-only secret, and no Git state persistence.

### Agent-dialog

- Create `apps/agent-dialog/src/workspace/workspace-git.ts`
  - Replace or wrap existing `workspace-git-status.ts`.
  - Provides ensure/status/diff/log/remote metadata sync.
- Modify `apps/agent-dialog/src/workspace/workspace-git-status.ts`
  - Keep compatibility export or move parser into `workspace-git.ts`.
- Modify `apps/agent-dialog/src/routes/session-routes.ts`
  - Add `/workspace/git/ensure`, `/workspace/git/diff`, `/workspace/git/log`.
  - Keep `/workspace/git/status`.
- Test `apps/agent-dialog/tests/workspace-git.test.ts`
  - Unit tests for ensure, ignore policy, diff, log, remote metadata file.
- Test `apps/agent-dialog/tests/session-routes.test.ts`
  - Route tests for new endpoints.

### Web

- Modify `apps/web/package.json`
  - Add `diff2html`.
- Modify `apps/web/src/index.css`
  - Import diff2html stylesheet.
- Modify `apps/web/src/lib/api/control-plane-client.ts`
  - Add remote config read/update APIs.
- Modify `apps/web/src/lib/api/agent-dialog-client.ts`
  - Add ensure/diff/log API types.
- Create `apps/web/src/components/tools/workspace-tool-hub.tsx`
  - Tool hub with development / integration / hosting sections.
- Create `apps/web/src/components/version-control/version-control-panel.tsx`
  - Version control tool page.
- Create `apps/web/src/components/version-control/diff-viewer.tsx`
  - diff2html renderer with fallback raw diff.
- Create `apps/web/src/components/version-control/git-remote-form.tsx`
  - Remote URL and write-only credential form.
- Modify `apps/web/src/pages/project-workspace-page.tsx`
  - Add tool hub and version-control tab integration.
  - Wire AI task handoff into existing Agent Dialog send flow.
- Test `apps/web/src/components/version-control/version-control-panel.test.tsx`
  - Status, remote form, AI task buttons.
- Test `apps/web/src/components/version-control/diff-viewer.test.tsx`
  - diff2html happy path and raw fallback.

### Docs

- Create `docs/protocols/workspace-version-control.md`
  - Current protocol for remote config, Git runtime APIs, `.agent-state/git-remote.json`, and AI Git task boundary.
- Modify `docs/protocols/README.md`
  - Add protocol entry.
- Modify `docs/modules/control-plane/README.md`
  - Add remote metadata and credential responsibility.
- Modify `docs/modules/agent-dialog/README.md`
  - Add sandbox Git service responsibility.
- Modify `docs/modules/web/README.md`
  - Add tool hub and version-control UI responsibility.
- Modify `README.md`
  - Register this plan and protocol.

---

## Task 1: Control-plane Git Remote Schema

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/resources/db/migration/V5__workspace_git_remote_credentials.sql`
- Modify: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Project.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/GitCredential.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/mapper/GitCredentialMapper.java`

- [x] **Step 1: Write migration for remote metadata and credential table**

Create `apps/control-plane/control-plane-app/src/main/resources/db/migration/V5__workspace_git_remote_credentials.sql`:

```sql
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_url TEXT;
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_name VARCHAR(64);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_credential_ref VARCHAR(64);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_credential_type VARCHAR(32);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_configured_at TIMESTAMPTZ;

UPDATE vw_projects
SET git_remote_name = 'origin'
WHERE git_remote_name IS NULL OR git_remote_name = '';

CREATE TABLE IF NOT EXISTS vw_git_credentials (
  credential_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  credential_type VARCHAR(32) NOT NULL,
  username VARCHAR(256),
  secret_ciphertext TEXT NOT NULL,
  secret_nonce VARCHAR(64) NOT NULL,
  key_id VARCHAR(128) NOT NULL,
  secret_hint VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vw_git_credentials_project_id
  ON vw_git_credentials(project_id);
```

- [x] **Step 2: Add Project entity fields**

Modify `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Project.java` so the class includes these fields before `createdAt`:

```java
  /** 默认 Git 远程仓库地址，不包含账号、密码、PAT 或 SSH 私钥。 */
  @TableField("git_remote_url")
  private String gitRemoteUrl;

  /** 默认 Git remote 名称，MVP 默认使用 origin。 */
  @TableField("git_remote_name")
  private String gitRemoteName;

  /** Git 凭证引用，指向加密凭证表或后续外部 secret。 */
  @TableField("git_credential_ref")
  private String gitCredentialRef;

  /** Git 凭证类型，例如 pat、password、ssh_key 或 none。 */
  @TableField("git_credential_type")
  private String gitCredentialType;

  /** 最近一次配置 Git remote 的时间，不代表最后 Git 状态。 */
  @TableField("git_remote_configured_at")
  private Instant gitRemoteConfiguredAt;
```

Update the constructor call sites later in Task 2 so Lombok all-args constructor remains valid.

- [x] **Step 3: Create GitCredential entity**

Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/GitCredential.java`:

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
 * 项目 Git 凭证密文记录，只保存加密后的 secret 和脱敏提示。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@TableName("vw_git_credentials")
public class GitCredential {
  /** 凭证主键，被项目表的 git_credential_ref 引用。 */
  @TableId(value = "credential_id", type = IdType.INPUT)
  private String credentialId;

  /** 凭证所属项目，避免跨项目误用。 */
  @TableField("project_id")
  private String projectId;

  /** 凭证类型，例如 pat、password 或 ssh_key。 */
  @TableField("credential_type")
  private String credentialType;

  /** Git 用户名或账号标识，展示时仍需脱敏。 */
  @TableField("username")
  private String username;

  /** 加密后的 PAT、密码或 SSH 私钥。 */
  @TableField("secret_ciphertext")
  private String secretCiphertext;

  /** AES-GCM nonce，解密时必须和密文一起使用。 */
  @TableField("secret_nonce")
  private String secretNonce;

  /** 加密主密钥标识，用于后续密钥轮换。 */
  @TableField("key_id")
  private String keyId;

  /** 脱敏提示，例如 ghp_****abcd，不能还原 secret。 */
  @TableField("secret_hint")
  private String secretHint;

  /** 凭证创建时间。 */
  @TableField("created_at")
  private Instant createdAt;

  /** 凭证更新时间。 */
  @TableField("updated_at")
  private Instant updatedAt;
}
```

- [x] **Step 4: Create GitCredentialMapper**

Create `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/mapper/GitCredentialMapper.java`:

```java
package com.vibework.controlplane.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.vibework.controlplane.domain.entity.GitCredential;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface GitCredentialMapper extends BaseMapper<GitCredential> {
}
```

- [x] **Step 5: Run control-plane tests**

Run:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
```

Expected: compile failures only for constructor/service wiring not updated yet, which Task 2 fixes. If migration syntax fails, fix before continuing.

---

## Task 2: Control-plane Remote Config API and Encryption

**Files:**
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/dto/UpdateGitRemoteRequest.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/vo/GitRemoteConfigView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/security/SecretCipher.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

- [x] **Step 1: Add DTO and safe VO**

Create `UpdateGitRemoteRequest.java`:

```java
package com.vibework.controlplane.domain.dto;

public record UpdateGitRemoteRequest(
    String remoteUrl,
    String remoteName,
    String credentialType,
    String username,
    String credentialSecret
) {
}
```

Create `GitRemoteConfigView.java`:

```java
package com.vibework.controlplane.domain.vo;

import java.time.Instant;

public record GitRemoteConfigView(
    String remoteUrl,
    String remoteName,
    String credentialType,
    boolean credentialConfigured,
    String usernameHint,
    String secretHint,
    Instant configuredAt
) {
}
```

- [x] **Step 2: Add SecretCipher**

Create `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/security/SecretCipher.java`:

```java
package com.vibework.controlplane.security;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Git secret 加解密工具，数据库只保存密文、nonce 和 key id。
 */
public class SecretCipher {
  private static final int GCM_TAG_BITS = 128;
  private static final int NONCE_BYTES = 12;

  private final String keyId;
  private final SecretKeySpec key;
  private final SecureRandom random = new SecureRandom();

  public SecretCipher(String keyId, String base64Key) {
    this.keyId = keyId;
    byte[] rawKey = Base64.getDecoder().decode(base64Key);
    this.key = new SecretKeySpec(rawKey, "AES");
  }

  public EncryptedSecret encrypt(String plaintext) {
    try {
      byte[] nonce = new byte[NONCE_BYTES];
      random.nextBytes(nonce);
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, nonce));
      byte[] ciphertext = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
      return new EncryptedSecret(
          Base64.getEncoder().encodeToString(ciphertext),
          Base64.getEncoder().encodeToString(nonce),
          keyId
      );
    } catch (GeneralSecurityException exception) {
      throw new IllegalStateException("GIT_SECRET_ENCRYPT_FAILED", exception);
    }
  }

  public String decrypt(String ciphertext, String nonce) {
    try {
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(
          Cipher.DECRYPT_MODE,
          key,
          new GCMParameterSpec(GCM_TAG_BITS, Base64.getDecoder().decode(nonce))
      );
      byte[] plaintext = cipher.doFinal(Base64.getDecoder().decode(ciphertext));
      return new String(plaintext, StandardCharsets.UTF_8);
    } catch (GeneralSecurityException exception) {
      throw new IllegalStateException("GIT_SECRET_DECRYPT_FAILED", exception);
    }
  }

  public record EncryptedSecret(String ciphertext, String nonce, String keyId) {
  }
}
```

Wire it in `ControlPlaneBeans` with properties:

```java
@Bean
SecretCipher gitSecretCipher(
    @Value("${vibe-work.git.secret-key-id:local-dev}") String keyId,
    @Value("${vibe-work.git.secret-key-base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=}") String base64Key
) {
  return new SecretCipher(keyId, base64Key);
}
```

Use a real 32-byte base64 key in local `.env`; the default is only for tests/dev.

- [x] **Step 3: Add service methods**

Add to `ProjectService`:

```java
GitRemoteConfigView getGitRemoteConfig(String projectId);

GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request);
```

In `ProjectServiceImpl`, inject `GitCredentialMapper` and `SecretCipher`. Implement:

```java
@Override
public synchronized GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request) {
  Project project = requireProject(projectId);
  Instant now = clock.instant();
  String remoteName = request.remoteName() == null || request.remoteName().isBlank() ? "origin" : request.remoteName();
  String credentialType = request.credentialType() == null || request.credentialType().isBlank()
      ? "none"
      : request.credentialType();
  String credentialRef = project.getGitCredentialRef();

  if (request.credentialSecret() != null && !request.credentialSecret().isBlank()) {
    credentialRef = Ids.newId("gitcred");
    SecretCipher.EncryptedSecret encrypted = secretCipher.encrypt(request.credentialSecret());
    GitCredential credential = new GitCredential(
        credentialRef,
        projectId,
        credentialType,
        request.username(),
        encrypted.ciphertext(),
        encrypted.nonce(),
        encrypted.keyId(),
        toSecretHint(request.credentialSecret()),
        now,
        now
    );
    gitCredentialMapper.insert(credential);
  }

  project.setGitRemoteUrl(request.remoteUrl());
  project.setGitRemoteName(remoteName);
  project.setGitCredentialRef(credentialRef);
  project.setGitCredentialType(credentialType);
  project.setGitRemoteConfiguredAt(now);
  project.setUpdatedAt(now);
  upsertProject(project);
  return toGitRemoteConfigView(project);
}
```

Add helper:

```java
private String toSecretHint(String secret) {
  if (secret == null || secret.isBlank()) {
    return null;
  }
  int suffixLength = Math.min(4, secret.length());
  return "****" + secret.substring(secret.length() - suffixLength);
}
```

Ensure `toGitRemoteConfigView` never returns `secretCiphertext`, `secretNonce`, or plaintext secret.

- [x] **Step 4: Add controller endpoints**

Modify `ProjectController`:

```java
@GetMapping("/projects/{projectId}/git/remote")
ResultData<GitRemoteConfigView> getGitRemote(@PathVariable String projectId) {
  return ResultData.success(projectBizService.getGitRemoteConfig(projectId));
}

@PatchMapping("/projects/{projectId}/git/remote")
ResultData<GitRemoteConfigView> updateGitRemote(
    @PathVariable String projectId,
    @RequestBody UpdateGitRemoteRequest request
) {
  return ResultData.success(projectBizService.updateGitRemoteConfig(projectId, request));
}
```

If `ProjectBizService` sits between controller and service, add matching methods there and delegate.

- [x] **Step 5: Add controller tests**

In `ProjectControllerTest`, add:

```java
@Test
void storesGitRemoteConfigWithoutReturningSecret() throws Exception {
  String projectJson = mockMvc.perform(post("/projects")
          .contentType(MediaType.APPLICATION_JSON)
          .content("""
              {"name":"Repo App","description":"demo","provider":"codex"}
              """))
      .andExpect(status().isOk())
      .andReturn()
      .getResponse()
      .getContentAsString();
  String projectId = JsonPath.read(projectJson, "$.data.projectId");

  mockMvc.perform(patch("/projects/" + projectId + "/git/remote")
          .contentType(MediaType.APPLICATION_JSON)
          .content("""
              {
                "remoteUrl":"https://github.com/example/repo.git",
                "remoteName":"origin",
                "credentialType":"pat",
                "username":"octocat",
                "credentialSecret":"ghp_secret_value"
              }
              """))
      .andExpect(status().isOk())
      .andExpect(jsonPath("$.data.remoteUrl").value("https://github.com/example/repo.git"))
      .andExpect(jsonPath("$.data.remoteName").value("origin"))
      .andExpect(jsonPath("$.data.credentialConfigured").value(true))
      .andExpect(jsonPath("$.data.secretHint").value("****alue"))
      .andExpect(content().string(not(containsString("ghp_secret_value"))));
}
```

- [x] **Step 6: Run control-plane tests**

Run:

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
```

Expected: PASS.

---

## Task 3: Agent-dialog Git Ensure, Diff, Log, and Remote Metadata

**Files:**
- Create: `apps/agent-dialog/src/workspace/workspace-git.ts`
- Modify: `apps/agent-dialog/src/workspace/workspace-git-status.ts`
- Modify: `apps/agent-dialog/src/routes/session-routes.ts`
- Test: `apps/agent-dialog/tests/workspace-git.test.ts`
- Test: `apps/agent-dialog/tests/session-routes.test.ts`

- [ ] **Step 1: Write workspace Git tests**

Create `apps/agent-dialog/tests/workspace-git.test.ts`:

```ts
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { ensureWorkspaceGitRepository, getWorkspaceGitDiff, getWorkspaceGitLog, writeGitRemoteState } from "../src/workspace/workspace-git";

function workspace() {
  return mkdtempSync(join(tmpdir(), "vibe-work-version-control-"));
}

describe("workspace git service", () => {
  it("initializes a repo and writes managed gitignore rules", async () => {
    const root = workspace();
    const result = await ensureWorkspaceGitRepository({ workspacePath: root });

    expect(result.git.isRepo).toBe(true);
    expect(existsSync(join(root, ".git"))).toBe(true);
    expect(readFileSync(join(root, ".gitignore"), "utf8")).toContain(".agent-state/");
  });

  it("preserves existing gitignore content", async () => {
    const root = workspace();
    writeFileSync(join(root, ".gitignore"), "custom.log\n", "utf8");

    await ensureWorkspaceGitRepository({ workspacePath: root });

    const content = readFileSync(join(root, ".gitignore"), "utf8");
    expect(content).toContain("custom.log");
    expect(content).toContain(".agent-state/");
  });

  it("returns diff and log from sandbox git state", async () => {
    const root = workspace();
    execFileSync("git", ["init", "-b", "main"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: root });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: root });
    writeFileSync(join(root, "README.md"), "before\n", "utf8");
    execFileSync("git", ["add", "README.md"], { cwd: root });
    execFileSync("git", ["commit", "-m", "init"], { cwd: root });
    writeFileSync(join(root, "README.md"), "after\n", "utf8");

    const diff = await getWorkspaceGitDiff({ workspacePath: root, path: "README.md" });
    const log = await getWorkspaceGitLog({ workspacePath: root, limit: 5 });

    expect(diff.diff).toContain("-before");
    expect(diff.diff).toContain("+after");
    expect(log.commits[0].message).toBe("init");
  });

  it("writes remote metadata without secrets", async () => {
    const root = workspace();
    await writeGitRemoteState({
      workspacePath: root,
      remoteName: "origin",
      remoteUrl: "https://github.com/example/repo.git",
      credentialRef: "gitcred_123",
      credentialType: "pat",
      secretInjected: true
    });

    const state = readFileSync(join(root, ".agent-state", "git-remote.json"), "utf8");
    expect(state).toContain("gitcred_123");
    expect(state).not.toContain("ghp_");
    expect(state).not.toContain("password");
  });
});
```

- [ ] **Step 2: Implement workspace-git service**

Create `apps/agent-dialog/src/workspace/workspace-git.ts`:

```ts
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { resolveWorkspacePath } from "./workspace-path";
import { getWorkspaceGitStatus, type WorkspaceGitStatus } from "./workspace-git-status";

const execFileAsync = promisify(execFile);
const DEFAULT_TIMEOUT_MS = 3000;
const MAX_DIFF_BYTES = 256 * 1024;
const MANAGED_IGNORE_BLOCK = [
  "# vibe_work managed",
  ".agent-state/",
  "node_modules/",
  "dist/",
  "build/",
  ".DS_Store",
  "# vibe_work managed end"
].join("\n");

export async function ensureWorkspaceGitRepository(input: { workspacePath: string; timeoutMs?: number }): Promise<WorkspaceGitStatus> {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const status = await getWorkspaceGitStatus({ workspacePath: root, timeoutMs });
  if (!status.git.isRepo) {
    await execGit(root, ["init", "-b", "main"], timeoutMs).catch(async () => {
      await execGit(root, ["init"], timeoutMs);
      await execGit(root, ["branch", "-M", "main"], timeoutMs).catch(() => undefined);
    });
  }
  await ensureGitignore(root);
  return getWorkspaceGitStatus({ workspacePath: root, timeoutMs });
}

export async function getWorkspaceGitDiff(input: { workspacePath: string; path: string; timeoutMs?: number; maxBytes?: number }) {
  const resolved = resolveWorkspacePath(input.workspacePath, input.path);
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = input.maxBytes ?? MAX_DIFF_BYTES;
  const { stdout } = await execFileAsync("git", ["diff", "--", input.path], {
    cwd: resolved.workspaceRoot,
    timeout: timeoutMs,
    maxBuffer: maxBytes + 4096
  });
  const diff = stdout.length > maxBytes ? stdout.slice(0, maxBytes) : stdout;
  return {
    path: input.path,
    status: "unknown",
    diff,
    truncated: stdout.length > maxBytes,
    maxBytes
  };
}

export async function getWorkspaceGitLog(input: { workspacePath: string; limit?: number; timeoutMs?: number }) {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 100);
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const format = "%h%x1f%an%x1f%ae%x1f%aI%x1f%s";
  const { stdout } = await execFileAsync("git", ["log", `-${limit}`, `--pretty=format:${format}`], {
    cwd: root,
    timeout: timeoutMs
  }).catch(() => ({ stdout: "" }));
  return {
    commits: stdout
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [hash, authorName, authorEmail, committedAt, message] = line.split("\u001f");
        return { hash, authorName, authorEmail, committedAt, message };
      })
  };
}

export async function writeGitRemoteState(input: {
  workspacePath: string;
  remoteName: string;
  remoteUrl: string;
  credentialRef?: string | null;
  credentialType?: string | null;
  secretInjected: boolean;
}) {
  const root = resolveWorkspacePath(input.workspacePath).workspaceRoot;
  const stateRoot = join(root, ".agent-state");
  await mkdir(stateRoot, { recursive: true });
  await writeFile(
    join(stateRoot, "git-remote.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        remoteName: input.remoteName,
        remoteUrl: input.remoteUrl,
        credentialRef: input.credentialRef ?? null,
        credentialType: input.credentialType ?? "none",
        secretInjected: input.secretInjected,
        injectedAt: new Date().toISOString()
      },
      null,
      2
    ),
    "utf8"
  );
}

async function ensureGitignore(root: string) {
  const file = join(root, ".gitignore");
  const current = await readFile(file, "utf8").catch(() => "");
  const required = [".agent-state/", "node_modules/", "dist/", "build/", ".DS_Store"];
  const missing = required.filter((rule) => !current.split(/\r?\n/).includes(rule));
  if (missing.length === 0) {
    return;
  }
  const prefix = current.endsWith("\n") || current.length === 0 ? "" : "\n";
  await writeFile(file, `${current}${prefix}${MANAGED_IGNORE_BLOCK}\n`, "utf8");
}

async function execGit(cwd: string, args: string[], timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, timeout: timeoutMs });
  return stdout;
}
```

- [ ] **Step 3: Add routes**

Modify `apps/agent-dialog/src/routes/session-routes.ts`:

```ts
app.post("/v1/sessions/:sessionId/workspace/git/ensure", async (request, reply) => {
  const session = sessionSupervisor.getSession(request.params.sessionId);
  const result = await ensureWorkspaceGitRepository({ workspacePath: session.workspacePath });
  return reply.send({ sessionId: session.id, ...result });
});

app.get("/v1/sessions/:sessionId/workspace/git/diff", async (request, reply) => {
  const session = sessionSupervisor.getSession(request.params.sessionId);
  const path = String((request.query as { path?: string }).path ?? "");
  const result = await getWorkspaceGitDiff({ workspacePath: session.workspacePath, path });
  return reply.send(result);
});

app.get("/v1/sessions/:sessionId/workspace/git/log", async (request, reply) => {
  const session = sessionSupervisor.getSession(request.params.sessionId);
  const limit = Number((request.query as { limit?: string }).limit ?? "20");
  const result = await getWorkspaceGitLog({ workspacePath: session.workspacePath, limit });
  return reply.send(result);
});
```

Adjust method names to match existing `SessionSupervisor` API; keep the route behavior identical.

- [ ] **Step 4: Run agent-dialog tests**

Run:

```bash
pnpm --dir apps/agent-dialog test -- workspace-git
pnpm --dir apps/agent-dialog test -- session-routes
```

Expected: PASS.

---

## Task 4: Web API Clients and diff2html

**Files:**
- Modify: `apps/web/package.json`
- Modify: `apps/web/src/index.css`
- Modify: `apps/web/src/lib/api/control-plane-client.ts`
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/components/version-control/diff-viewer.tsx`
- Test: `apps/web/src/components/version-control/diff-viewer.test.tsx`

- [ ] **Step 1: Add diff2html dependency**

Run:

```bash
pnpm --dir apps/web add diff2html
```

Expected: `apps/web/package.json` and lockfile update.

- [ ] **Step 2: Import diff2html CSS**

Modify `apps/web/src/index.css`:

```css
@import "highlight.js/styles/github-dark.css";
@import "diff2html/bundles/css/diff2html.min.css";
```

Keep existing imports; do not remove app styles.

- [ ] **Step 3: Add API types**

In `control-plane-client.ts`, add:

```ts
export interface GitRemoteConfig {
  remoteUrl: string | null
  remoteName: string
  credentialType: "pat" | "password" | "ssh_key" | "none" | string
  credentialConfigured: boolean
  usernameHint?: string | null
  secretHint?: string | null
  configuredAt?: string | null
}

export interface UpdateGitRemoteConfigInput {
  remoteUrl: string
  remoteName: string
  credentialType: string
  username?: string
  credentialSecret?: string
}
```

Add functions:

```ts
export async function getProjectGitRemote(projectId: string): Promise<GitRemoteConfig> {
  const response = await fetch(`${API_BASE_URL}/projects/${projectId}/git/remote`);
  const body = await response.json();
  if (!response.ok || body.success === false) {
    throw new Error(body?.error?.message ?? "Git remote 读取失败");
  }
  return body.data;
}

export async function updateProjectGitRemote(projectId: string, input: UpdateGitRemoteConfigInput): Promise<GitRemoteConfig> {
  const response = await fetch(`${API_BASE_URL}/projects/${projectId}/git/remote`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input)
  });
  const body = await response.json();
  if (!response.ok || body.success === false) {
    throw new Error(body?.error?.message ?? "Git remote 保存失败");
  }
  return body.data;
}
```

In `agent-dialog-client.ts`, add:

```ts
export interface WorkspaceGitDiff {
  path: string
  status: WorkspaceGitFileStatus | "unknown"
  diff: string
  truncated: boolean
  maxBytes: number
}

export interface WorkspaceGitCommit {
  hash: string
  message: string
  authorName: string
  authorEmail: string
  committedAt: string
}

export interface WorkspaceGitLog {
  commits: WorkspaceGitCommit[]
}
```

Add `ensureWorkspaceGitRepository`, `getWorkspaceGitDiff`, and `getWorkspaceGitLog` following existing `getWorkspaceGitStatus` fetch style.

- [ ] **Step 4: Create DiffViewer**

Create `apps/web/src/components/version-control/diff-viewer.tsx`:

```tsx
import { html } from "diff2html"

interface DiffViewerProps {
  diff: string
  truncated?: boolean
}

export function DiffViewer({ diff, truncated }: DiffViewerProps) {
  if (!diff.trim()) {
    return <div className="text-sm text-muted-foreground">当前文件没有可展示的 Git diff。</div>
  }

  try {
    const rendered = html(diff, {
      drawFileList: false,
      matching: "lines",
      outputFormat: "line-by-line"
    })
    return (
      <div className="space-y-2">
        {truncated ? <div className="text-xs text-amber-400">Diff 已截断，仅展示前半部分。</div> : null}
        <div className="overflow-auto rounded-md border border-border" dangerouslySetInnerHTML={{ __html: rendered }} />
      </div>
    )
  } catch {
    return (
      <pre className="overflow-auto rounded-md border border-border p-3 text-xs">
        {diff}
      </pre>
    )
  }
}
```

- [ ] **Step 5: Test DiffViewer**

Create `apps/web/src/components/version-control/diff-viewer.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import { DiffViewer } from "./diff-viewer"

describe("DiffViewer", () => {
  it("renders unified diff through diff2html", () => {
    render(<DiffViewer diff={"diff --git a/a.txt b/a.txt\n@@ -1 +1 @@\n-old\n+new"} />)
    expect(screen.getByText("a.txt")).toBeInTheDocument()
  })

  it("shows empty diff state", () => {
    render(<DiffViewer diff="" />)
    expect(screen.getByText("当前文件没有可展示的 Git diff。")).toBeInTheDocument()
  })
})
```

- [ ] **Step 6: Run Web tests**

Run:

```bash
pnpm --dir apps/web test -- diff-viewer
pnpm --dir apps/web typecheck
```

Expected: PASS.

---

## Task 5: Tool Hub and Version Control UI

**Files:**
- Create: `apps/web/src/components/tools/workspace-tool-hub.tsx`
- Create: `apps/web/src/components/version-control/version-control-panel.tsx`
- Create: `apps/web/src/components/version-control/git-remote-form.tsx`
- Modify: `apps/web/src/pages/project-workspace-page.tsx`
- Test: `apps/web/src/components/version-control/version-control-panel.test.tsx`

- [ ] **Step 1: Create tool hub**

Create `apps/web/src/components/tools/workspace-tool-hub.tsx`:

```tsx
import { Code2, Eye, GitBranch, Plug, SquareTerminal } from "lucide-react"

export type WorkspaceToolId = "preview" | "editor" | "terminal" | "version-control" | "integration-management"

interface WorkspaceToolHubProps {
  onOpenTool: (toolId: WorkspaceToolId) => void
}

const tools = [
  { id: "preview", title: "预览", description: "查看运行结果和端口", icon: Eye },
  { id: "editor", title: "编辑器", description: "查看文件、源码和文档", icon: Code2 },
  { id: "terminal", title: "终端", description: "进入 sandbox 命令行", icon: SquareTerminal },
  { id: "version-control", title: "版本控制", description: "查看 Git 状态、diff 和历史", icon: GitBranch },
  { id: "integration-management", title: "集成管理", description: "管理环境变量和外部服务", icon: Plug }
] as const

export function WorkspaceToolHub({ onOpenTool }: WorkspaceToolHubProps) {
  return (
    <div className="h-full overflow-auto p-6">
      <section className="mx-auto max-w-5xl space-y-6">
        <header>
          <h2 className="text-xl font-semibold">开发工具</h2>
          <p className="text-sm text-muted-foreground">提供代码编辑、实时预览与调试能力，支持全流程开发与版本管理</p>
        </header>
        <div className="grid gap-3 md:grid-cols-2">
          {tools.map((tool) => {
            const Icon = tool.icon
            return (
              <button
                key={tool.id}
                type="button"
                className="flex items-center justify-between rounded-md border border-border bg-card px-4 py-3 text-left hover:bg-accent"
                onClick={() => onOpenTool(tool.id)}
              >
                <span className="flex items-center gap-3">
                  <Icon className="size-5 text-muted-foreground" />
                  <span>
                    <span className="block text-sm font-medium">{tool.title}</span>
                    <span className="block text-xs text-muted-foreground">{tool.description}</span>
                  </span>
                </span>
                <span className="text-lg">+</span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
```

- [ ] **Step 2: Create remote form**

Create `apps/web/src/components/version-control/git-remote-form.tsx`:

```tsx
import { useState } from "react"
import type { GitRemoteConfig, UpdateGitRemoteConfigInput } from "@/lib/api/control-plane-client"

interface GitRemoteFormProps {
  config?: GitRemoteConfig | null
  onSave: (input: UpdateGitRemoteConfigInput) => Promise<void>
}

export function GitRemoteForm({ config, onSave }: GitRemoteFormProps) {
  const [remoteUrl, setRemoteUrl] = useState(config?.remoteUrl ?? "")
  const [credentialSecret, setCredentialSecret] = useState("")
  const [saving, setSaving] = useState(false)

  async function submit() {
    setSaving(true)
    try {
      await onSave({
        remoteUrl,
        remoteName: config?.remoteName ?? "origin",
        credentialType: "pat",
        credentialSecret: credentialSecret || undefined
      })
      setCredentialSecret("")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <label className="block text-xs text-muted-foreground">远程仓库</label>
      <input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={remoteUrl} onChange={(event) => setRemoteUrl(event.target.value)} />
      <label className="block text-xs text-muted-foreground">PAT / 密码 / SSH key（只写入，不回显）</label>
      <input className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm" value={credentialSecret} onChange={(event) => setCredentialSecret(event.target.value)} type="password" />
      <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" type="button" disabled={saving || !remoteUrl} onClick={submit}>
        保存 remote
      </button>
    </div>
  )
}
```

- [ ] **Step 3: Create VersionControlPanel**

Create `apps/web/src/components/version-control/version-control-panel.tsx`:

```tsx
import { useEffect, useState } from "react"
import { DiffViewer } from "./diff-viewer"
import { GitRemoteForm } from "./git-remote-form"
import type { GitRemoteConfig, UpdateGitRemoteConfigInput } from "@/lib/api/control-plane-client"
import type { WorkspaceGitDiff, WorkspaceGitLog, WorkspaceGitStatus } from "@/lib/api/agent-dialog-client"

interface VersionControlPanelProps {
  projectId: string
  gitStatus?: WorkspaceGitStatus | null
  gitLog?: WorkspaceGitLog | null
  gitRemote?: GitRemoteConfig | null
  loadStatus: () => Promise<void>
  loadDiff: (path: string) => Promise<WorkspaceGitDiff>
  saveRemote: (input: UpdateGitRemoteConfigInput) => Promise<void>
  sendAiTask: (text: string) => void
}

export function VersionControlPanel({ gitStatus, gitLog, gitRemote, loadStatus, loadDiff, saveRemote, sendAiTask }: VersionControlPanelProps) {
  const [selectedDiff, setSelectedDiff] = useState<WorkspaceGitDiff | null>(null)

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  return (
    <div className="grid h-full grid-cols-[320px_1fr] gap-4 p-4">
      <aside className="space-y-4 overflow-auto">
        <section className="rounded-md border border-border p-3">
          <div className="text-sm font-medium">当前分支：{gitStatus?.git.branch ?? "未知"}</div>
          <div className="text-xs text-muted-foreground">HEAD：{gitStatus?.git.head ?? "无提交"}</div>
          <div className="text-xs text-muted-foreground">{gitStatus?.git.clean ? "工作区干净" : "存在未提交变更"}</div>
          <button className="mt-2 rounded-md border border-border px-2 py-1 text-xs" type="button" onClick={() => void loadStatus()}>
            刷新
          </button>
        </section>

        <GitRemoteForm config={gitRemote} onSave={saveRemote} />

        <section className="space-y-2">
          <h3 className="text-sm font-medium">变更文件</h3>
          {gitStatus?.files.map((file) => (
            <button
              key={file.path}
              type="button"
              className="block w-full rounded-md border border-border px-3 py-2 text-left text-xs hover:bg-accent"
              onClick={async () => setSelectedDiff(await loadDiff(file.path))}
            >
              {file.path} · {file.status}
            </button>
          ))}
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-medium">交给 AI</h3>
          <button type="button" className="block w-full rounded-md border border-border px-3 py-2 text-left text-xs" onClick={() => sendAiTask("请检查当前 Git 变更，生成合适 commit message，并完成提交。")}>
            提交当前变更
          </button>
          <button type="button" className="block w-full rounded-md border border-border px-3 py-2 text-left text-xs" onClick={() => sendAiTask("请检查 remote 配置和当前分支，然后把当前提交推送到远端。")}>
            推送到远端
          </button>
        </section>
      </aside>

      <main className="overflow-auto rounded-md border border-border p-3">
        {selectedDiff ? <DiffViewer diff={selectedDiff.diff} truncated={selectedDiff.truncated} /> : <div className="text-sm text-muted-foreground">选择一个变更文件查看 diff。</div>}
        <section className="mt-6 space-y-2">
          <h3 className="text-sm font-medium">提交历史</h3>
          {gitLog?.commits.map((commit) => (
            <div key={commit.hash} className="rounded-md border border-border p-2 text-xs">
              <div>{commit.message}</div>
              <div className="text-muted-foreground">{commit.hash} · {commit.authorName} · {commit.committedAt}</div>
            </div>
          ))}
        </section>
      </main>
    </div>
  )
}
```

- [ ] **Step 4: Wire tabs in project workspace page**

Modify `project-workspace-page.tsx`:

```tsx
type WorkspaceToolTab = { type: "tool-hub" } | { type: "version-control" }
```

Add state for active tool tab and render:

```tsx
{activeToolTab?.type === "tool-hub" ? <WorkspaceToolHub onOpenTool={openTool} /> : null}
{activeToolTab?.type === "version-control" ? (
  <VersionControlPanel
    projectId={projectId}
    gitStatus={gitStatus}
    gitLog={gitLog}
    gitRemote={gitRemote}
    loadStatus={loadGitStatus}
    loadDiff={loadGitDiff}
    saveRemote={saveGitRemote}
    sendAiTask={(text) => sendMessage(text)}
  />
) : null}
```

Adapt names to existing local state and message send function.

- [ ] **Step 5: Add Web tests**

Create `version-control-panel.test.tsx` with:

```tsx
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { VersionControlPanel } from "./version-control-panel"

describe("VersionControlPanel", () => {
  it("sends push request as an AI task", async () => {
    const sendAiTask = vi.fn()
    render(
      <VersionControlPanel
        projectId="project_1"
        gitStatus={{ sessionId: "s", workspacePath: "/tmp/ws", git: { available: true, isRepo: true, branch: "main", head: "abc1234", clean: true }, files: [], refreshedAt: "now" }}
        gitLog={{ commits: [] }}
        gitRemote={{ remoteUrl: "https://github.com/example/repo.git", remoteName: "origin", credentialType: "pat", credentialConfigured: true }}
        loadStatus={vi.fn().mockResolvedValue(undefined)}
        loadDiff={vi.fn()}
        saveRemote={vi.fn()}
        sendAiTask={sendAiTask}
      />
    )
    await userEvent.click(screen.getByText("推送到远端"))
    expect(sendAiTask).toHaveBeenCalledWith(expect.stringContaining("推送到远端"))
  })
})
```

- [ ] **Step 6: Run Web validation**

Run:

```bash
pnpm --dir apps/web test -- version-control
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
```

Expected: PASS.

---

## Task 6: Protocol and Module Docs

**Files:**
- Create: `docs/protocols/workspace-version-control.md`
- Modify: `docs/protocols/README.md`
- Modify: `docs/modules/control-plane/README.md`
- Modify: `docs/modules/agent-dialog/README.md`
- Modify: `docs/modules/web/README.md`
- Modify: `README.md`

- [ ] **Step 1: Create protocol doc**

Create `docs/protocols/workspace-version-control.md`:

```md
# Workspace Version Control Protocol

日期：2026-05-12

## 边界

- control-plane 保存 remote URL、remote name、credentialRef 和加密凭证。
- agent-dialog 读取 sandbox `.git` 的实时状态，提供 ensure/status/diff/log。
- Web 展示状态和 diff2html，不直接执行 commit/push/pull/branch/merge/rebase/conflict resolution。
- 数据库不保存最后 branch、HEAD、dirty 状态或 push 结果。
- `.agent-state/git-remote.json` 不保存账号密码、PAT、SSH 私钥明文。

## Control-plane API

- `GET /projects/{projectId}/git/remote`
- `PATCH /projects/{projectId}/git/remote`

## Agent-dialog API

- `POST /v1/sessions/{sessionId}/workspace/git/ensure`
- `GET /v1/sessions/{sessionId}/workspace/git/status`
- `GET /v1/sessions/{sessionId}/workspace/git/diff?path=<path>`
- `GET /v1/sessions/{sessionId}/workspace/git/log?limit=20`
```

- [ ] **Step 2: Update indexes**

Add entries to:

```text
docs/protocols/README.md
docs/modules/control-plane/README.md
docs/modules/agent-dialog/README.md
docs/modules/web/README.md
README.md
```

README entry:

```md
- `docs/superpowers/plans/2026-05-12-workspace-version-control-plan.md`：workspace 版本管理实施计划，覆盖 Git 初始化、remote 配置、加密凭证、sandbox Git API、diff2html 和 AI Git 任务入口。
```

- [ ] **Step 3: Run documentation scan**

Run:

```bash
rg -n --glob '!docs/superpowers/plans/2026-05-12-workspace-version-control-plan.md' "账号密码.*\\.agent-state|PAT.*\\.agent-state|SSH 私钥.*\\.agent-state|git_default_branch|lastSyncAt" docs
```

Expected: no matches that contradict the version-control boundary.

---

## Task 7: Full Verification

**Files:** no new files.

- [ ] **Step 1: Run backend tests**

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml test
pnpm --dir apps/agent-dialog test
```

Expected: PASS.

- [ ] **Step 2: Run frontend tests**

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
```

Expected: PASS.

- [ ] **Step 3: Manual smoke**

1. Start services with the existing dev scripts.
2. Open Web at `http://127.0.0.1:5173`.
3. Open a project workspace.
4. Click “新标签页”.
5. Open “版本控制”.
6. Confirm Git status reads from sandbox.
7. Add remote URL and PAT.
8. Confirm Web response does not show the secret.
9. Confirm `.agent-state/git-remote.json` contains `credentialRef` but no secret.
10. Click “推送到远端” and confirm it sends an AI message instead of direct UI push.

---

## Self-Review Notes

- Spec coverage: covers tool hub, Git init, `.gitignore`, remote URL, encrypted credential storage, `.agent-state` non-secret metadata, status/diff/log, diff2html, and AI Git task boundary.
- Security boundary: database may store encrypted credentials; Web and `.agent-state` must never expose plaintext secret.
- Git state boundary: database does not store current branch, HEAD, dirty status, push result, or last observed Git status.
- Scope deferred: terminal implementation and full integration management remain separate future plans.
