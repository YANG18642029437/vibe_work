# Agent Dialog Skills Center Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 落地 Agent Dialog Skills Center 第一版，让 control-plane 管理 Skill 与版本制品，agent-dialog 负责拉取、安装和同步状态，Web 通过 agent-dialog 展示并添加可用 Skill。

**Architecture:** control-plane 作为 Skill registry 与 Aliyun OSS 制品代理，不进入 sandbox 文件系统；agent-dialog 作为 `.skills/`、`.agent-state/skills` 和 `.agent-state/agent-instructions` 的唯一写入者，并通过现有 runtime config sync 回传安装状态与 workspace 运行时系统提示词全文；Web 只调用 agent-dialog browser API，展示来源、分类、版本和安装状态。

**Tech Stack:** Java 21 + Spring Boot + MyBatis Plus + Flyway + Aliyun OSS SDK、Fastify + TypeScript + Vitest、React + TanStack Query + shadcn/ui + lucide-react、YAML `index.yml`。

---

日期：2026-05-15  
状态：待实施  
关联设计：
- `docs/superpowers/specs/2026-05-15-agent-dialog-skills-center-design.md`
- `docs/assets/web/2026-05-15-agent-dialog-skill-list-mockup.svg`

---

## 1. 当前代码事实

1. `apps/control-plane/control-plane-app/src/main/resources/db/migration/` 当前最新 migration 是 `V7__sandbox_runtime_configs.sql`。
2. `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/` 存放 MyBatis Plus entity，实体类已有类级和字段注释风格。
3. `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java` 是现有 REST controller 参考。
4. `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java` 是 service + mapper 编排参考。
5. `apps/agent-dialog/src/routes/runtime-config-routes.ts` 已提供 runtime config 写入和 callback sync，安装 Skill 可以复用 `RuntimeConfigStore`。
6. `apps/agent-dialog/src/server.ts` 已集中注册 health、provider、upload、session、runtime-config routes。
7. `apps/agent-dialog/src/workspace/workspace-ignore.ts` 已有 workspace ignore 相关能力，可复用或扩展 `.skills/` ignore 写入。
8. `apps/web/src/lib/api/agent-dialog-client.ts` 是 Web 调用 agent-dialog 的统一 client。
9. `apps/web/src/components/chat/message-input-toolbar.tsx` 已承载输入框下方工具按钮，Skill 按钮应接入这里。
10. `apps/web/src/components/chat/agent-dialog-panel.tsx` 持有当前工作台会话和 `agentDialogBaseUrl`，适合挂载技能弹窗。
11. 不修改用户项目已有 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml` 或 `.claude/`；workspace 运行时提示词写入 `.agent-state/agent-instructions/workspace-system-prompt.md`。

## 2. File Structure

### 2.1 control-plane

- Create: `apps/control-plane/control-plane-app/src/main/resources/db/migration/V8__skills_center.sql`
  - 创建 `vw_skill_categories`、`vw_skills`、`vw_skill_versions`、`vw_skill_artifacts`，写入两条分类种子数据。
- Modify: `apps/control-plane/control-plane-app/src/test/resources/schema.sql`
  - 同步 H2 测试 schema。
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/enums/SkillSourceType.java`
  - 保存 `official`、`community` 来源枚举。
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillCategory.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Skill.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillVersion.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillArtifact.java`
  - 按 AGENTS 注释规则补类级和字段注释。
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillCategoryMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillVersionMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillArtifactMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/CreateSkillRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/UpdateSkillRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/UploadSkillVersionRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillCatalogView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillResolveView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SkillStorageProperties.java`
- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
  - 增加 `vibe-work.skill-storage` 配置。
- Modify: `apps/control-plane/control-plane-app/pom.xml`
  - 增加 Aliyun OSS SDK 依赖。
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/SkillObjectStorage.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/AliyunOssSkillObjectStorage.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/StoredSkillObject.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/SkillService.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/SkillServiceImpl.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/SkillController.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/SkillControllerTest.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/service/SkillPackageValidatorTest.java`

### 2.2 agent-dialog

- Modify: `apps/agent-dialog/package.json`
  - 增加 `yaml` 依赖，用于稳定写入 `.skills/index.yml`。
- Modify: `apps/agent-dialog/src/config.ts`
  - 增加 `controlPlane.baseUrl`、`controlPlane.token`、`controlPlane.timeoutMs`。
- Create: `apps/agent-dialog/src/skills/skill-types.ts`
  - 定义 catalog、resolve、registry、index 和安装状态类型。
- Create: `apps/agent-dialog/src/skills/control-plane-skill-client.ts`
  - 调用 control-plane `/agent-dialog/skills`、`/agent-dialog/skill/{skillCode}/resolve`、`/agent-dialog/skill/artifact/{artifactId}/download`。
- Create: `apps/agent-dialog/src/skills/skill-registry-store.ts`
  - 读写 `.agent-state/skills/registry.lock.json`、`sync-state.json`。
- Create: `apps/agent-dialog/src/skills/skill-index.ts`
  - 根据 registry 重建 `.skills/index.yml`。
- Create: `apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts`
  - 根据 runtime 状态生成 `.agent-state/agent-instructions/workspace-system-prompt.md` 和 `manifest.json`。
- Create: `apps/agent-dialog/src/agent-instructions/agent-instruction-sync.ts`
  - 将 Markdown 全文写入 runtime config `agent.system_prompt`。
- Create: `apps/agent-dialog/src/skills/skill-package-installer.ts`
  - 下载后校验 sha256、检查 zip entry、规范根目录并原子替换 `.skills/<skillCode>/`。
- Create: `apps/agent-dialog/src/skills/skill-service.ts`
  - 汇总 catalog + 本地 registry，执行 install，重建 workspace 系统提示词并触发 runtime config sync。
- Create: `apps/agent-dialog/src/routes/skill-routes.ts`
  - 注册 `GET /v1/skills` 和 `POST /v1/skill/:skillCode/install`。
- Modify: `apps/agent-dialog/src/server.ts`
  - 注册 skill routes。
- Test: `apps/agent-dialog/tests/skills/skill-registry-store.test.ts`
- Test: `apps/agent-dialog/tests/skills/skill-index.test.ts`
- Test: `apps/agent-dialog/tests/agent-instructions/workspace-system-prompt.test.ts`
- Test: `apps/agent-dialog/tests/skills/skill-package-installer.test.ts`
- Test: `apps/agent-dialog/tests/skill-routes.test.ts`

### 2.3 web

- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
  - 增加 `listSkills` 和 `installSkill`。
- Create: `apps/web/src/hooks/use-agent-skills.ts`
  - 封装 skills query、install mutation、状态刷新。
- Create: `apps/web/src/components/chat/skill-center-dialog.tsx`
  - 渲染技能列表、来源筛选、分类筛选、添加/已添加/可更新状态。
- Modify: `apps/web/src/components/chat/message-input-toolbar.tsx`
  - 增加 Skill 按钮入口和 badge。
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
  - 挂载技能弹窗状态，并传入 `agentDialogBaseUrl`。
- Test: `apps/web/src/components/chat/skill-center-dialog.test.tsx`
- Test: `apps/web/src/components/chat/message-input-toolbar.test.tsx`

### 2.4 docs and runbook

- Create: `docs/protocols/skill-center.md`
  - 记录 control-plane 内部 API、agent-dialog browser API、`.skills/index.yml` 和 registry 格式。
- Create: `docs/runbooks/skill-center-smoke.md`
  - 记录本地 control-plane + agent-dialog + web smoke。
- Modify: `README.md`
  - 登记 plan、protocol 和 runbook。

---

## 3. Implementation Tasks

### Task 1: control-plane schema and domain model

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/resources/db/migration/V8__skills_center.sql`
- Modify: `apps/control-plane/control-plane-app/src/test/resources/schema.sql`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/enums/SkillSourceType.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillCategory.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Skill.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillVersion.java`
- Create: `apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillArtifact.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillCategoryMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillVersionMapper.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillArtifactMapper.java`

- [x] **Step 1: Write migration with tables and seed categories**

Create `V8__skills_center.sql` with four tables. Use `varchar` enum fields plus check constraints for portability:

```sql
create table if not exists vw_skill_categories (
  id bigserial primary key,
  category_code varchar(64) not null unique,
  display_name varchar(128) not null,
  description varchar(512),
  sort_order integer not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into vw_skill_categories (category_code, display_name, description, sort_order, enabled)
values
  ('integration_service', '集成服务', '对接外部服务、平台能力、API 和数据源的 Skill', 10, true),
  ('development_feature', '开发功能', '辅助代码生成、项目维护、调试和工程化开发的 Skill', 20, true)
on conflict (category_code) do update set
  display_name = excluded.display_name,
  description = excluded.description,
  sort_order = excluded.sort_order,
  enabled = excluded.enabled,
  updated_at = now();

create table if not exists vw_skills (
  id bigserial primary key,
  skill_code varchar(96) not null unique,
  display_name varchar(160) not null,
  description varchar(512) not null,
  content text,
  source_type varchar(32) not null default 'official',
  category_id bigint not null references vw_skill_categories(id),
  status varchar(32) not null default 'draft',
  latest_version_id bigint,
  latest_version_name varchar(64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_vw_skills_source_type check (source_type in ('official', 'community')),
  constraint chk_vw_skills_status check (status in ('draft', 'active', 'archived')),
  constraint chk_vw_skills_code check (skill_code ~ '^[a-z0-9][a-z0-9-]{1,94}[a-z0-9]$')
);

create table if not exists vw_skill_versions (
  id bigserial primary key,
  skill_id bigint not null references vw_skills(id),
  version_name varchar(64) not null,
  content text,
  manifest_json text,
  change_log text,
  status varchar(32) not null default 'draft',
  published_at timestamptz,
  published_by varchar(128),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uk_vw_skill_versions_skill_version unique (skill_id, version_name),
  constraint chk_vw_skill_versions_status check (status in ('draft', 'published', 'archived')),
  constraint chk_vw_skill_versions_semver check (version_name ~ '^[0-9]+\\.[0-9]+\\.[0-9]+(-[A-Za-z0-9.-]+)?$')
);

create table if not exists vw_skill_artifacts (
  id bigserial primary key,
  skill_id bigint not null references vw_skills(id),
  skill_version_id bigint not null references vw_skill_versions(id),
  artifact_kind varchar(32) not null default 'package',
  provider varchar(32) not null default 'aliyun_oss',
  bucket_name varchar(128) not null,
  object_key varchar(512) not null,
  original_filename varchar(255) not null,
  content_type varchar(128) not null,
  file_size bigint not null,
  sha256 varchar(64) not null,
  status varchar(32) not null default 'uploaded',
  created_by varchar(128),
  created_at timestamptz not null default now(),
  constraint uk_vw_skill_artifacts_object unique (provider, bucket_name, object_key),
  constraint chk_vw_skill_artifacts_kind check (artifact_kind = 'package'),
  constraint chk_vw_skill_artifacts_provider check (provider = 'aliyun_oss'),
  constraint chk_vw_skill_artifacts_status check (status in ('uploaded', 'active', 'archived')),
  constraint chk_vw_skill_artifacts_sha check (sha256 ~ '^[a-f0-9]{64}$')
);
```

- [x] **Step 2: Mirror schema for H2 tests**

Append equivalent H2 DDL to `schema.sql`. Use `bigint generated by default as identity`, remove PostgreSQL regex constraints, and preserve unique keys and foreign keys so controller tests catch relationship mistakes.

- [x] **Step 3: Add enum and entity classes**

Create `SkillSourceType` with serialized values:

```java
package com.vibework.controlplane.domain.enums;

/** Skill 来源类型，第一版只区分官方和社区。 */
public enum SkillSourceType {
  OFFICIAL("official"),
  COMMUNITY("community");

  private final String value;

  SkillSourceType(String value) {
    this.value = value;
  }

  public String value() {
    return value;
  }

  public static SkillSourceType fromValue(String value) {
    for (SkillSourceType type : values()) {
      if (type.value.equals(value)) {
        return type;
      }
    }
    throw new IllegalArgumentException("Unsupported skill source type: " + value);
  }
}
```

Create the four entity classes with `@TableName` and `@TableField` names matching the SQL. Use `Long id`, `Instant createdAt`, `Instant updatedAt`, and field comments for every persisted field.

- [x] **Step 4: Add MyBatis mappers**

Create four `BaseMapper<T>` interfaces with `@Mapper`, following `SandboxRuntimeConfigMapper`.

- [x] **Step 5: Run control-plane compilation**

Run:

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-app -am -DskipTests compile
```

Expected: PASS and new entities compile.

- [ ] **Step 6: Commit schema and domain model**

```bash
git add apps/control-plane/control-plane-app/src/main/resources/db/migration/V8__skills_center.sql \
  apps/control-plane/control-plane-app/src/test/resources/schema.sql \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/enums/SkillSourceType.java \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillCategory.java \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/Skill.java \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillVersion.java \
  apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/domain/entity/SkillArtifact.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillCategoryMapper.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillMapper.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillVersionMapper.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/SkillArtifactMapper.java
git commit -m "feat: add skill center schema"
```

### Task 2: control-plane Skill storage and validation

**Files:**
- Modify: `apps/control-plane/control-plane-app/pom.xml`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SkillStorageProperties.java`
- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/SkillObjectStorage.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/AliyunOssSkillObjectStorage.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage/StoredSkillObject.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/SkillPackageValidator.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/service/SkillPackageValidatorTest.java`

- [x] **Step 1: Add failing validator tests**

Create `SkillPackageValidatorTest` that builds in-memory zip files and asserts:

```java
assertThat(validator.validate(zipWith("SKILL.md", "# Demo")).entryPath()).isEqualTo("SKILL.md");
assertThatThrownBy(() -> validator.validate(zipWith("../evil.txt", "x"))).hasMessageContaining("unsafe zip entry");
assertThatThrownBy(() -> validator.validate(zipWith("demo.bin", "x"))).hasMessageContaining("missing SKILL.md, skill.yaml, or README.md");
```

- [x] **Step 2: Run validator test and confirm failure**

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=SkillPackageValidatorTest test
```

Expected: FAIL because `SkillPackageValidator` does not exist.

- [x] **Step 3: Add storage configuration**

Add `SkillStorageProperties` with `@ConfigurationProperties(prefix = "vibe-work.skill-storage")`. Fields:

```java
private String provider = "aliyun_oss";
private String aliyunEndpoint;
private String aliyunRegion;
private String bucket;
private String basePath = "vibe-work/skills";
private String accessKeyId;
private String accessKeySecret;
private long maxUploadBytes = 52_428_800L;
```

In `application.yml`, add the exact environment mapping from the design:

```yaml
vibe-work:
  skill-storage:
    provider: ${VIBE_WORK_SKILL_STORAGE_PROVIDER:aliyun_oss}
    aliyun-endpoint: ${VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT:}
    aliyun-region: ${VIBE_WORK_SKILL_STORAGE_ALIYUN_REGION:}
    bucket: ${VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET:}
    base-path: ${VIBE_WORK_SKILL_STORAGE_BASE_PATH:vibe-work/skills}
    access-key-id: ${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID:}
    access-key-secret: ${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET:}
    max-upload-bytes: ${VIBE_WORK_SKILL_MAX_UPLOAD_BYTES:52428800}
```

- [x] **Step 4: Add Aliyun OSS dependency and storage implementation**

Add dependency to `control-plane-app/pom.xml`:

```xml
<dependency>
  <groupId>com.aliyun.oss</groupId>
  <artifactId>aliyun-sdk-oss</artifactId>
  <version>3.18.1</version>
</dependency>
```

Implement `SkillObjectStorage` with `put`, `openStream`, `exists`, `delete`. `AliyunOssSkillObjectStorage` must throw `BizException` when endpoint, bucket, access key id, or access key secret is blank, and must never return OSS credentials in responses.

- [x] **Step 5: Implement `SkillPackageValidator`**

Validator rules:

1. Reject zip larger than `maxUploadBytes`.
2. Reject absolute paths, `..`, blank names and directory traversal.
3. Count entries and reject more than `512` file entries.
4. Require one of `SKILL.md`, `skill.yaml`, `README.md` after optional single-root stripping.
5. Return entry path, normalized root mode and sha256.
6. Do not execute or parse package scripts.

- [x] **Step 6: Run validator test and compile**

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=SkillPackageValidatorTest test
mvn -f apps/control-plane/pom.xml -pl control-plane-app -am -DskipTests compile
```

Expected: PASS.

- [ ] **Step 7: Commit storage layer**

```bash
git add apps/control-plane/control-plane-app/pom.xml \
  apps/control-plane/control-plane-app/src/main/resources/application.yml \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SkillStorageProperties.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/storage \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/SkillPackageValidator.java \
  apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/service/SkillPackageValidatorTest.java
git commit -m "feat: add skill artifact storage"
```

### Task 3: control-plane Skill APIs

**Files:**
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/CreateSkillRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/UpdateSkillRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto/UploadSkillVersionRequest.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillCatalogView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo/SkillResolveView.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/SkillService.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/SkillServiceImpl.java`
- Create: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/SkillController.java`
- Test: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/SkillControllerTest.java`

- [x] **Step 1: Write failing controller tests**

Add tests covering:

1. `POST /skill` creates a Skill with `sourceType=official` and `categoryCode=development_feature`.
2. Invalid `sourceType` returns `400`.
3. Unknown `categoryCode` returns `400`.
4. `GET /agent-dialog/skills` only returns active Skill with latest published version and active package.
5. `GET /agent-dialog/skill/{skillCode}/resolve` returns `artifactId`, `downloadUrl`, `sha256`, `versionName`.

Use `MockMvc` and H2, matching `ProjectControllerTest`.

- [x] **Step 2: Run controller test and confirm failure**

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=SkillControllerTest test
```

Expected: FAIL because `SkillController` does not exist.

- [x] **Step 3: Implement DTO and VO contracts**

Use these API fields:

```json
{
  "skillCode": "project-memory-manager",
  "displayName": "Project Memory Manager",
  "description": "维护项目记忆文档的官方 Skill",
  "sourceType": "official",
  "categoryCode": "development_feature"
}
```

`SkillCatalogView` items must include `skillCode`、`displayName`、`description`、`sourceType`、`category`、`latestVersionName`、`artifactId`、`sha256`、`updatedAt`。

- [x] **Step 4: Implement service rules**

`SkillServiceImpl` must enforce:

1. `skillCode` regex `^[a-z0-9][a-z0-9-]{1,94}[a-z0-9]$`。
2. `sourceType` defaults to `official` when omitted。
3. `categoryCode` must refer to enabled category。
4. Draft version can replace package; published version package cannot be overwritten。
5. Publishing a version sets `vw_skills.status=active`、`latest_version_id`、`latest_version_name`。
6. Agent-dialog catalog excludes draft, archived and package-less versions。

- [x] **Step 5: Implement routes in `SkillController`**

Routes:

```text
POST /skill
GET /skill
PUT /skill/{skillCode}
POST /skill/{skillCode}/version
PUT /skill/{skillCode}/version/{versionName}
POST /skill/{skillCode}/version/{versionName}/publish
POST /skill/{skillCode}/version/{versionName}/archive
GET /agent-dialog/skills
GET /agent-dialog/skill/{skillCode}/resolve
GET /agent-dialog/skill/artifact/{artifactId}/download
```

All responses should use `ResultData` for JSON APIs. The download route streams bytes through control-plane and sets `content-type: application/zip` plus `content-disposition` with the original filename.

- [x] **Step 6: Run controller tests and full control-plane tests**

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-app -Dtest=SkillControllerTest test
mvn -f apps/control-plane/pom.xml test
```

Expected: PASS.

- [ ] **Step 7: Commit Skill API**

```bash
git add apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/dto \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/domain/vo \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/SkillService.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/SkillServiceImpl.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/SkillController.java \
  apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/SkillControllerTest.java
git commit -m "feat: expose skill center api"
```

### Task 4: agent-dialog catalog and install backend

**Files:**
- Modify: `apps/agent-dialog/package.json`
- Modify: `apps/agent-dialog/src/config.ts`
- Create: `apps/agent-dialog/src/skills/skill-types.ts`
- Create: `apps/agent-dialog/src/skills/control-plane-skill-client.ts`
- Create: `apps/agent-dialog/src/skills/skill-registry-store.ts`
- Create: `apps/agent-dialog/src/skills/skill-index.ts`
- Create: `apps/agent-dialog/src/agent-instructions/workspace-system-prompt.ts`
- Create: `apps/agent-dialog/src/agent-instructions/agent-instruction-sync.ts`
- Create: `apps/agent-dialog/src/skills/skill-package-installer.ts`
- Create: `apps/agent-dialog/src/skills/skill-service.ts`
- Create: `apps/agent-dialog/src/routes/skill-routes.ts`
- Modify: `apps/agent-dialog/src/server.ts`
- Test: `apps/agent-dialog/tests/skills/skill-registry-store.test.ts`
- Test: `apps/agent-dialog/tests/skills/skill-index.test.ts`
- Test: `apps/agent-dialog/tests/agent-instructions/workspace-system-prompt.test.ts`
- Test: `apps/agent-dialog/tests/skills/skill-package-installer.test.ts`
- Test: `apps/agent-dialog/tests/skill-routes.test.ts`

- [x] **Step 1: Add failing registry and index tests**

`skill-registry-store.test.ts` must assert that upserting an install writes `.agent-state/skills/registry.lock.json` with:

```json
{
  "schemaVersion": 1,
  "skills": [
    {
      "skillCode": "project-memory-manager",
      "displayName": "Project Memory Manager",
      "description": "维护项目记忆文档的官方 Skill",
      "sourceType": "official",
      "category": {
        "categoryCode": "development_feature",
        "displayName": "开发功能"
      },
      "versionName": "0.1.0",
      "artifactId": 1,
      "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "installPath": ".skills/project-memory-manager",
      "entryPath": "SKILL.md",
      "source": "control_plane",
      "installedAt": "2026-05-15T00:00:00.000Z"
    }
  ]
}
```

`skill-index.test.ts` must assert `.skills/index.yml` contains `schemaVersion`、`generatedAt` and a `skills` list with `skillCode`、`displayName`、`description`、`sourceType`、`category`、`versionName`、`entryPath`。

- [x] **Step 2: Add failing workspace system prompt tests**

`workspace-system-prompt.test.ts` must assert that generating runtime instructions writes:

```text
.agent-state/agent-instructions/workspace-system-prompt.md
.agent-state/agent-instructions/manifest.json
```

The Markdown file must contain:

```md
# Workspace Runtime Instructions

## Workspace Skills

当前 workspace 可能安装了本地 Skills。

- Skill 索引文件：`.skills/index.yml`
- Skill 根目录：`.skills/<skillCode>/`
- 当用户任务需要某个 Skill 时，先读取 `.skills/index.yml`，再读取对应 `entryPath` 的 `SKILL.md`
- 不要执行 Skill 包内脚本或二进制
```

The manifest test must assert `promptFile` equals `.agent-state/agent-instructions/workspace-system-prompt.md`, `sections[0].sectionKey` equals `workspace-skills`, and `contentSha256` is a 64-character lowercase hex string.

- [x] **Step 3: Add failing package installer tests**

Tests must cover:

1. zip root file `SKILL.md` extracts to `.skills/project-memory-manager/SKILL.md`。
2. zip single root `project-memory-manager-0.1.0/SKILL.md` strips the root。
3. zip entry `../evil.txt` fails and keeps old install directory。
4. sha256 mismatch fails before replacing old directory。

- [x] **Step 4: Add failing route tests**

`skill-routes.test.ts` must cover:

1. `GET /v1/skills` returns `skills=[]` and `source=unconfigured` when control-plane base URL is absent。
2. `GET /v1/skills` merges control-plane catalog with registry and returns `installStatus=installed`。
3. `POST /v1/skill/project-memory-manager/install` downloads, installs, writes registry, writes index and returns install status immediately。
4. control-plane catalog failure maps to `502` with `control_plane_skill_catalog_failed`。
5. successful install writes `.agent-state/agent-instructions/workspace-system-prompt.md` and upserts runtime config `configType=agent.system_prompt` with full Markdown `content`。

- [x] **Step 5: Install package extraction dependency**

Run:

```bash
pnpm --dir apps/agent-dialog add yaml@^2.8.1
```

- [x] **Step 6: Implement config and client**

Add to `AgentDialogConfig`:

```ts
controlPlane: {
  baseUrl?: string;
  token?: string;
  timeoutMs: number;
}
```

Read env:

```text
CONTROL_PLANE_BASE_URL
CONTROL_PLANE_AGENT_DIALOG_TOKEN
CONTROL_PLANE_SKILL_TIMEOUT_MS
```

`ControlPlaneSkillClient` should use `fetch`, strip trailing slash from base URL, add bearer token when configured, and expose `configured()` so routes can return `source=unconfigured` without throwing.

- [x] **Step 7: Implement registry, index, workspace system prompt and installer**

Rules:

1. `.agent-state/skills/registry.lock.json` is the install truth source。
2. `.skills/index.yml` is rebuilt from registry after every successful install。
3. `.skills/` must be added to workspace `.gitignore` if missing。
4. Install target is always `.skills/<skillCode>/`。
5. Write to temp directory under `.agent-state/skills/tmp/` and use atomic rename for final replace。
6. Registry and index update only after sha256 validation and safe extraction succeed。
7. `.agent-state/agent-instructions/workspace-system-prompt.md` is rebuilt after install and on startup restore。
8. `agent.system_prompt` runtime config uses `configKey=workspace-system-prompt` and stores the full Markdown content in `configData.content`。
9. Do not write or modify `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml` or `.claude/`。
10. If runtime config sync fails, keep the install and return sync status `failed`。

- [x] **Step 8: Implement route registration**

Add `registerSkillRoutes(app, { supervisor, controlPlane: options.controlPlane, callback: options.callback })` in `server.ts`. Use the current session process state root and workspace root from `SessionSupervisor.requireProcess(sessionId)` when an install route needs session context. If the browser API does not already carry a `sessionId`, require `sessionId` query parameter on install and list local installed status from that session.

- [x] **Step 9: Run agent-dialog tests**

```bash
pnpm --dir apps/agent-dialog test -- tests/skills/skill-registry-store.test.ts tests/skills/skill-index.test.ts tests/agent-instructions/workspace-system-prompt.test.ts tests/skills/skill-package-installer.test.ts tests/skill-routes.test.ts
pnpm --dir apps/agent-dialog typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit agent-dialog backend**

```bash
git add apps/agent-dialog/package.json apps/agent-dialog/pnpm-lock.yaml \
  apps/agent-dialog/src/config.ts apps/agent-dialog/src/server.ts \
  apps/agent-dialog/src/skills apps/agent-dialog/src/agent-instructions apps/agent-dialog/src/routes/skill-routes.ts \
  apps/agent-dialog/tests/skills apps/agent-dialog/tests/agent-instructions apps/agent-dialog/tests/skill-routes.test.ts
git commit -m "feat: install skills from agent dialog"
```

### Task 5: Web Skill center dialog

**Files:**
- Modify: `apps/web/src/lib/api/agent-dialog-client.ts`
- Create: `apps/web/src/hooks/use-agent-skills.ts`
- Create: `apps/web/src/components/chat/skill-center-dialog.tsx`
- Modify: `apps/web/src/components/chat/message-input-toolbar.tsx`
- Modify: `apps/web/src/components/chat/agent-dialog-panel.tsx`
- Test: `apps/web/src/components/chat/skill-center-dialog.test.tsx`
- Test: `apps/web/src/components/chat/message-input-toolbar.test.tsx`

- [x] **Step 1: Add failing Web tests**

`skill-center-dialog.test.tsx` must render:

1. 来源筛选：全部、官方、社区。
2. 分类筛选：全部、集成服务、开发功能。
3. Skill rows with source badge, category badge, latest version and status button.
4. `已添加` button disabled for installed Skill。
5. `可更新` button enabled for update available Skill。

`message-input-toolbar.test.tsx` must assert that the Skill button exists, has accessible label `技能`, and opens the dialog through a callback prop.

- [x] **Step 2: Run Web tests and confirm failure**

```bash
pnpm --dir apps/web test -- src/components/chat/skill-center-dialog.test.tsx src/components/chat/message-input-toolbar.test.tsx
```

Expected: FAIL because component and client APIs do not exist.

- [x] **Step 3: Extend agent-dialog client**

Add types:

```ts
export interface AgentSkillSummary {
  skillCode: string;
  displayName: string;
  description: string;
  sourceType: "official" | "community";
  category: { categoryCode: string; displayName: string };
  latestVersionName: string;
  installed: boolean;
  installedVersionName?: string;
  updateAvailable: boolean;
  installStatus: "not_installed" | "installed" | "update_available" | "degraded";
}
```

Add methods:

```ts
listSkills(agentDialogBaseUrl: string, sessionId: string): Promise<AgentSkillSummary[]>
installSkill(agentDialogBaseUrl: string, sessionId: string, skillCode: string, version?: string): Promise<AgentSkillSummary>
```

- [x] **Step 4: Implement hook and dialog**

`useAgentSkills` should:

1. Query `GET /v1/skills?sessionId=<sessionId>` only when base URL and session ID exist。
2. Call `POST /v1/skill/{skillCode}/install?sessionId=<sessionId>` on add/update。
3. Invalidate/refetch after install success。
4. Surface loading, empty and error states。

`skill-center-dialog.tsx` should follow the saved mockup: left-side filters, dense list, icon square, source/category badges, and compact status buttons. Use lucide icons for toolbar/filter affordances and shadcn `Dialog`/`Button`/`Badge`/`ScrollArea` components already present in the app.

- [x] **Step 5: Wire toolbar and panel**

`message-input-toolbar.tsx` receives `onOpenSkills` and renders a compact Skill icon button near existing tools. `agent-dialog-panel.tsx` owns dialog open state and passes current `agentDialogBaseUrl` plus active `sessionId` into `SkillCenterDialog`.

- [x] **Step 6: Run Web tests and typecheck**

```bash
pnpm --dir apps/web test -- src/components/chat/skill-center-dialog.test.tsx src/components/chat/message-input-toolbar.test.tsx
pnpm --dir apps/web typecheck
```

Expected: PASS.

- [ ] **Step 7: Commit Web Skill UI**

```bash
git add apps/web/src/lib/api/agent-dialog-client.ts \
  apps/web/src/hooks/use-agent-skills.ts \
  apps/web/src/components/chat/skill-center-dialog.tsx \
  apps/web/src/components/chat/message-input-toolbar.tsx \
  apps/web/src/components/chat/agent-dialog-panel.tsx \
  apps/web/src/components/chat/skill-center-dialog.test.tsx \
  apps/web/src/components/chat/message-input-toolbar.test.tsx
git commit -m "feat: show available skills in web"
```

### Task 6: docs, protocol and smoke verification

**Files:**
- Create: `docs/protocols/skill-center.md`
- Create: `docs/runbooks/skill-center-smoke.md`
- Modify: `README.md`

- [x] **Step 1: Write protocol doc**

`docs/protocols/skill-center.md` must include:

1. control-plane management APIs under `/skill`。
2. control-plane agent-dialog APIs under `/agent-dialog/skills` and `/agent-dialog/skill/...`。
3. agent-dialog browser APIs under `/v1/skills` and `/v1/skill/{skillCode}/install`。
4. `.agent-state/skills/registry.lock.json` schema。
5. `.skills/index.yml` schema。
6. `.agent-state/agent-instructions/workspace-system-prompt.md` schema and generated content rules。
7. `agent.system_prompt` runtime config schema, including full Markdown `configData.content`。
8. Security rules: no OSS credentials, no script execution, `.skills/` ignored by git, no writes to `AGENTS.md` or `CLAUDE.md`。

- [x] **Step 2: Write smoke runbook**

`docs/runbooks/skill-center-smoke.md` must include exact smoke commands:

```bash
./scripts/dev/start-control-plane.sh
./scripts/dev/start-agent-dialog.sh
./scripts/dev/start-web.sh

curl -s http://127.0.0.1:8080/agent-dialog/skills
curl -s 'http://127.0.0.1:8787/v1/skills?sessionId=<sessionId>'
curl -s -X POST 'http://127.0.0.1:8787/v1/skill/project-memory-manager/install?sessionId=<sessionId>' \
  -H 'content-type: application/json' \
  -d '{}'
test -f /workspace/projects/<projectId>/.agent-state/agent-instructions/workspace-system-prompt.md
```

Use placeholders only for live runtime values that must come from the running session, such as `<sessionId>` and `<projectId>`, and explain how to obtain them from Web network logs or agent-dialog session create response.

- [x] **Step 3: Register docs in README**

Add README entries for:

```text
docs/superpowers/plans/2026-05-15-agent-dialog-skills-center-plan.md
docs/protocols/skill-center.md
docs/runbooks/skill-center-smoke.md
```

- [x] **Step 4: Run complete verification**

```bash
mvn -f apps/control-plane/pom.xml test
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
git diff --check
```

Expected: PASS.

- [ ] **Step 5: Commit docs and smoke runbook**

```bash
git add docs/protocols/skill-center.md docs/runbooks/skill-center-smoke.md README.md
git commit -m "docs: add skill center protocol"
```

---

## 4. Execution Order

1. Task 1 creates database and domain facts.
2. Task 2 adds storage and package validation without exposing user-facing API.
3. Task 3 exposes control-plane APIs and verifies catalog/resolve/download behavior.
4. Task 4 makes agent-dialog consume the catalog, own installation state, and generate/sync workspace runtime system prompt Markdown.
5. Task 5 adds the Web experience on top of agent-dialog APIs.
6. Task 6 closes documentation and smoke verification.

This order keeps every commit independently testable and avoids Web depending on an unimplemented backend contract.

## 5. Acceptance Checklist

- [x] `POST /skill` creates one Skill with `sourceType` and `categoryCode` validation.
- [x] Draft Skill version upload stores zip in Aliyun OSS and records sha256.
- [x] Published versions cannot overwrite package contents.
- [x] `GET /agent-dialog/skills` returns only active Skill with latest published package.
- [x] Web never calls control-plane Skill APIs directly.
- [ ] `GET /v1/skills` returns installed, update and degraded state based on local registry.
- [x] `POST /v1/sessions/{sessionId}/skills/{skillCode}/install` extracts package to `.skills/<skillCode>/`.
- [x] `.skills/index.yml` is rebuilt after install and contains only non-sensitive fields.
- [x] `.agent-state/skills/registry.lock.json` records installed Skill facts.
- [x] Runtime config sync writes `configType=skill.installation` and `restorePolicy=sandbox_local`.
- [x] `.agent-state/agent-instructions/workspace-system-prompt.md` is generated without touching user `AGENTS.md` or `CLAUDE.md`.
- [x] Runtime config sync writes `configType=agent.system_prompt` and stores the full Markdown content in `configData.content`.
- [x] `.skills/` is present in workspace `.gitignore` after install.
- [x] Web Skill dialog shows source, category, version, add, installed and update states.
- [x] All verification commands in Task 6 pass.

## 6. Risk Notes

1. Aliyun OSS credentials are deployment secrets; unit tests should use mocked `SkillObjectStorage` rather than real OSS.
2. agent-dialog install must update registry only after extraction succeeds, otherwise `.skills/index.yml` can advertise a broken Skill.
3. The browser API needs a reliable session context for local install state. If current Web wiring does not pass session ID to toolbar components, Task 5 must thread it from `agent-dialog-panel.tsx`.
4. Community Skill is a source label only in v1; it does not grant execution privileges.
5. `.skills/` ignore insertion should append a missing line without removing user-maintained `.gitignore` content.
6. The generated system prompt is saved to the database in full; keep it platform-only and exclude credentials, tokens, download URLs and user business instructions.
