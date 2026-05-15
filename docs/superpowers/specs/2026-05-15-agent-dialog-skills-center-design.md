# Agent Dialog Skills Center 设计

日期：2026-05-15  
状态：设计已确认，待实施计划  
关联模块：`apps/control-plane`、`apps/agent-dialog`、`docs/runbooks`  
参考项目：`/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub`

---

## 1. 背景

`vibe_work` 当前已经形成 Java control-plane、OpenSandbox sandbox、容器内 agent-dialog 和 Web 工作台的最小闭环。随着 agent-dialog 能力增加，需要一个官方 Skills Center 存放、上传、更新和分发本项目认可的 Skill，方便容器内 agent-dialog 在启动或用户触发时拉取最新官方 Skill。

参考 `skills_hub` 时，本项目只保留 Skill 与 Skill Version 管理，不引入审核、AI review、分类标签、仓库绑定、CLI release、安装事件、前台展示站等复杂能力。Skills Center 是 control-plane 的一个轻量子域，不拆独立服务。

## 2. 目标

1. control-plane 新增 `SkillController`，提供 Skill 创建、查询、更新、版本上传、版本发布和制品下载能力。
2. 使用对象存储抽象保存 Skill zip 包，数据库只保存元数据、版本状态、对象 Key 和 sha256。
3. 支持上传新 Skill 版本，支持更新未发布的 draft 版本。
4. agent-dialog 通过 control-plane 拉取官方 Skill 列表、解析目标版本并下载 zip。
5. 发布版本只做静态解析和基础安全校验，不进入审核流。
6. 已发布版本不可覆盖，避免容器内更新结果不可复现。
7. 第一版只服务本项目官方 Skill，不做公开市场和多租户治理。

## 3. 非目标

1. 不实现审核、驳回、AI review、人工审批队列。
2. 不实现分类、标签、评分、评论、公开展示站。
3. 不实现 repository binding、规则包同步、CLI 二进制分发。
4. 不执行包内 `scripts/`、`src/`、`dist/` 或任何可执行内容。
5. 不由 control-plane 进入 sandbox 文件系统安装 Skill。
6. 不把 Skill 包内容保存进数据库。
7. 不把对象存储密钥硬编码进仓库；只允许环境变量或 Kubernetes Secret 注入。

## 4. 模块边界

```text
control-plane
  = Skill registry + Skill version metadata + object storage + download API

agent-dialog
  = 拉取官方 Skill registry + 下载 zip + sha256 校验 + 容器内原子安装/更新

OpenSandbox
  = sandbox 生命周期和容器执行层，不承载 Skill registry 事实源
```

control-plane 只负责提供官方 Skill 事实源和下载入口，不管理 agent-dialog 本地安装状态。agent-dialog 可在 `.agent-state/skills/registry.lock.json` 记录已安装版本、sha256、安装时间和来源 URL。

## 5. 命名约定

领域对象统一使用单数：

| 类型 | 命名 |
|---|---|
| Controller | `SkillController` |
| Service | `SkillService` |
| 主实体 | `Skill` |
| 版本实体 | `SkillVersion` |
| 制品实体 | `SkillArtifact` |
| 管理端基础路径 | `/skill` |
| agent-dialog 列表路径 | `/agent-dialog/skills` |

接口命名规则：

1. 管理端操作 Skill 资源族时使用 `/skill`。
2. 单个 Skill 使用 `/skill/{skillCode}`。
3. Skill 版本使用 `/skill/{skillCode}/version` 和 `/skill/{skillCode}/version/{versionName}`。
4. agent-dialog 获取集合时使用 `/agent-dialog/skills`，解析和下载单个目标时使用 `/agent-dialog/skill/...`。

## 6. 数据模型

### 6.1 `vw_skills`

保存 Skill 主数据和当前 latest 发布版本。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `skill_code` | 稳定机器名，只允许小写字母、数字、短横线 |
| `display_name` | 展示名，可使用中文 |
| `description` | 简短说明 |
| `content` | 从 `SKILL.md` 或 README 提取的当前说明正文 |
| `status` | `draft`、`active`、`archived` |
| `latest_version_id` | 当前已发布 latest 版本 ID |
| `latest_version_name` | 当前已发布 latest 语义化版本 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

约束：

1. `skill_code` 全局唯一。
2. 只有 `active` 且存在 published 版本的 Skill 会进入 agent-dialog 可拉取列表。

### 6.2 `vw_skill_versions`

保存 Skill 版本快照。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `skill_id` | 所属 Skill |
| `version_name` | SemVer 版本，例如 `0.1.0` |
| `content` | 当前版本的 `SKILL.md` 或说明正文快照 |
| `manifest_json` | 从 `skill.yaml` 或文档推断出的 manifest JSON |
| `change_log` | 版本说明 |
| `status` | `draft`、`published`、`archived` |
| `published_at` | 发布时间 |
| `published_by` | 发布人标识 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

约束：

1. `(skill_id, version_name)` 唯一。
2. `version_name` 必须符合 SemVer。
3. `published` 版本不可覆盖包内容，只能归档或新增版本。
4. `draft` 版本允许替换 zip 包和 manifest，便于上传后修正。

### 6.3 `vw_skill_artifacts`

保存 Skill 包制品在对象存储中的位置。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `skill_id` | 所属 Skill |
| `skill_version_id` | 所属 SkillVersion |
| `artifact_kind` | 第一版固定 `package` |
| `provider` | 对象存储 provider，例如 `s3_compatible`、`aliyun_oss` |
| `bucket_name` | bucket 名称 |
| `object_key` | 后端生成的对象 Key |
| `original_filename` | 上传文件名 |
| `content_type` | 内容类型 |
| `file_size` | 文件大小 |
| `sha256` | zip 包 SHA-256 |
| `status` | `uploaded`、`active`、`archived` |
| `created_by` | 上传人标识 |
| `created_at` | 创建时间 |

约束：

1. `(provider, bucket_name, object_key)` 唯一。
2. 一个 published 版本只有一个 `active package` 制品。
3. draft 版本替换包时，旧制品标记 `archived`，新制品标记 `active`。

## 7. 对象存储抽象

control-plane 新增 `SkillObjectStorage` 抽象：

```java
public interface SkillObjectStorage {
  StoredSkillObject put(PutSkillObjectCommand command);

  SkillObjectStream openStream(String objectKey);

  boolean exists(String objectKey);

  void delete(String objectKey);
}
```

第一版实现按对象存储抽象落地，推荐先支持 S3-compatible provider，兼容 MinIO 和多数云厂商 S3 网关。若直接接阿里云 OSS，可增加 `aliyun_oss` provider，但业务层只依赖 `SkillObjectStorage`。

建议配置：

```yaml
vibe-work:
  skill-storage:
    provider: ${VIBE_WORK_SKILL_STORAGE_PROVIDER:s3_compatible}
    endpoint: ${VIBE_WORK_SKILL_STORAGE_ENDPOINT:}
    region: ${VIBE_WORK_SKILL_STORAGE_REGION:}
    bucket: ${VIBE_WORK_SKILL_STORAGE_BUCKET:}
    base-path: ${VIBE_WORK_SKILL_STORAGE_BASE_PATH:vibe-work/skills}
    access-key-id: ${VIBE_WORK_SKILL_STORAGE_ACCESS_KEY_ID:}
    access-key-secret: ${VIBE_WORK_SKILL_STORAGE_ACCESS_KEY_SECRET:}
    max-upload-bytes: ${VIBE_WORK_SKILL_MAX_UPLOAD_BYTES:52428800}
```

对象 Key 由 control-plane 生成：

```text
{basePath}/{skillCode}/versions/{versionName}/packages/{sha256}.zip
```

业务入参中的 `skillCode` 和 `versionName` 必须先通过白名单校验后才能参与对象 Key 拼接。

## 8. Skill 包规则

第一版兼容 `skills_hub` 的包规范，但只取最小子集。

包格式：

```text
<skill-code>-<version>.zip
  SKILL.md       # 强推荐
  skill.yaml     # 可选，存在时作为结构化事实来源
  README.md      # 可选
  scripts/       # 可选，只存储和提示，不执行
  docs/          # 可选
  examples/      # 可选
  assets/        # 可选
```

接收规则：

1. 只接收 `.zip`。
2. 包中必须至少存在 `SKILL.md`、`skill.yaml`、`README.md` 之一。
3. 必须通过 Zip Slip 检查，禁止 `../`、绝对路径和空文件名。
4. 单包大小默认不超过 50 MiB。
5. 解压后的文件数量和单文件大小需要设置上限，防止 zip bomb。
6. 存在 `scripts/`、`src/`、`dist/` 时只记录 warning，不阻断上传。
7. 上传流程不执行包内任何内容。
8. `skill.yaml` 与路径入参冲突时，请求失败，由上传方修正。

manifest 提取顺序：

1. 优先读取 `skill.yaml`。
2. 其次读取 `SKILL.md` front matter。
3. 再使用 `SKILL.md` 一级标题或 `README.md` 标题推断。
4. 最后使用路径入参 `skillCode` 和 `versionName` 兜底。

## 9. 管理端 API

所有管理端 API 第一版沿用 control-plane 当前统一响应 `ResultData<T>`。后续如接入鉴权，写操作需要限制为本地管理员或内部服务身份。

### 9.1 创建 Skill

```text
POST /skill
```

请求：

```json
{
  "skillCode": "project-memory-manager",
  "displayName": "Project Memory Manager",
  "description": "维护项目记忆文档的官方 Skill"
}
```

规则：

1. `skillCode` 创建后不可修改。
2. 新 Skill 默认 `draft`，发布第一个版本后变为 `active`。

### 9.2 查询 Skill 列表

```text
GET /skill?page=1&size=20&keyword=memory&status=active
```

返回列表包含 `skillCode`、`displayName`、`description`、`status`、`latestVersionName`、`updatedAt`。

### 9.3 查询单个 Skill

```text
GET /skill/{skillCode}
```

返回 Skill 基础信息、版本摘要和当前 active artifact 摘要。

### 9.4 更新 Skill 基础信息

```text
PUT /skill/{skillCode}
```

允许更新 `displayName`、`description`、`status`。`status=archived` 后不再进入 agent-dialog 列表，但历史版本仍可保留。

### 9.5 上传或创建版本

```text
POST /skill/{skillCode}/version
Content-Type: multipart/form-data
```

表单字段：

| 字段 | 说明 |
|---|---|
| `versionName` | SemVer 版本 |
| `changeLog` | 版本说明 |
| `file` | zip 包 |
| `upsertDraft` | 是否允许替换同版本 draft，默认 `false` |
| `createdBy` | 上传人标识，可选 |

行为：

1. 如果版本不存在，创建 `draft` 版本并上传 active package。
2. 如果同版本为 `draft` 且 `upsertDraft=true`，归档旧 package，替换为新 package，并刷新 manifest。
3. 如果同版本为 `published`，返回冲突错误。
4. 上传成功后不自动发布，除非后续明确增加 `publish=true` 参数。

### 9.6 更新 draft 版本元数据

```text
PUT /skill/{skillCode}/version/{versionName}
```

允许更新 `changeLog`，也可通过 multipart 替换 draft 包。published 版本不可更新。

### 9.7 发布版本

```text
POST /skill/{skillCode}/version/{versionName}/publish
```

请求：

```json
{
  "publishedBy": "admin"
}
```

行为：

1. 版本必须存在且有 active package。
2. 版本状态改为 `published`。
3. Skill 状态改为 `active`。
4. 更新 `vw_skills.latest_version_id` 和 `latest_version_name`。
5. 同一个 Skill 可有多个 published 版本，但 latest 只指向一个。

### 9.8 归档版本

```text
POST /skill/{skillCode}/version/{versionName}/archive
```

归档后不再被 `latest` 自动解析。若归档的是 latest，需要按 SemVer 选择下一个 published 版本，或让 Skill 暂时没有 latest。

## 10. agent-dialog API

agent-dialog 只消费已发布、可下载的官方 Skill。

### 10.1 拉取可用 Skill 列表

```text
GET /agent-dialog/skills
```

返回：

```json
{
  "skills": [
    {
      "skillCode": "project-memory-manager",
      "displayName": "Project Memory Manager",
      "description": "维护项目记忆文档的官方 Skill",
      "latestVersionName": "0.1.0",
      "sha256": "..."
    }
  ]
}
```

### 10.2 解析下载目标

```text
GET /agent-dialog/skill/{skillCode}/resolve?version=0.1.0
```

`version` 为空时解析 latest。

返回：

```json
{
  "skillCode": "project-memory-manager",
  "versionName": "0.1.0",
  "artifactId": 1001,
  "filename": "project-memory-manager-0.1.0.zip",
  "sha256": "...",
  "fileSize": 12345,
  "downloadUrl": "http://control-plane/agent-dialog/skill/artifact/1001/download"
}
```

### 10.3 下载制品

```text
GET /agent-dialog/skill/artifact/{artifactId}/download
```

返回 zip 二进制流，`Content-Disposition` 使用原始文件名。下载前必须再次确认 artifact、version、skill 都处于可下载状态。

## 11. agent-dialog 安装与更新策略

agent-dialog 侧建议目录：

```text
.agent-state/
  skills/
    registry.lock.json
    tmp/
skills/
  <skillCode>/
    SKILL.md
    ...
```

更新流程：

1. 调用 `GET /agent-dialog/skills` 获取官方 Skill 列表。
2. 对比本地 `registry.lock.json` 中的 `skillCode/versionName/sha256`。
3. 需要安装或更新时调用 resolve。
4. 下载 zip 到临时目录。
5. 校验 sha256。
6. 做 Zip Slip 安全解压。
7. 解压到临时目录后原子替换 `skills/<skillCode>`。
8. 更新 `registry.lock.json`。

失败策略：

1. 下载失败不影响 agent-dialog 启动。
2. sha256 不匹配时删除临时文件，保留旧版本。
3. 解压失败时保留旧版本。
4. 单个 Skill 更新失败不阻断其它 Skill。

## 12. 错误与幂等

1. 创建重复 `skillCode` 返回冲突错误。
2. 上传同版本 published 包返回冲突错误。
3. 上传同版本 draft 且未传 `upsertDraft=true` 返回冲突错误。
4. 重复发布同一版本返回成功或明确幂等响应，不重复创建 artifact。
5. resolve 不存在的版本返回未找到。
6. 下载 archived artifact 返回未找到。

## 13. 安全边界

1. 对象存储访问密钥只通过环境变量或 Kubernetes Secret 注入。
2. 下载 API 不返回对象存储真实长期凭证。
3. 第一版由 control-plane 代理下载流，避免把对象存储签名 URL 暴露给 agent-dialog。
4. 上传包不执行任何代码。
5. Zip Slip、路径长度、文件数量、单包大小必须在上传和 agent-dialog 解压两侧各校验一次。
6. `skillCode`、`versionName`、`objectKey` 不能接受任意路径片段。

## 14. 测试与验收

control-plane：

1. `POST /skill` 能创建 Skill，重复创建返回冲突错误。
2. `POST /skill/{skillCode}/version` 能上传 zip、生成 sha256、写入对象存储和数据库。
3. draft 版本可通过 `upsertDraft=true` 替换包，published 版本不可覆盖。
4. `POST /skill/{skillCode}/version/{versionName}/publish` 能更新 Skill latest。
5. `GET /agent-dialog/skills` 只返回 active + published + active package 的 Skill。
6. `resolve` 默认返回 latest，指定版本时返回对应 published 版本。
7. `download` 返回 zip 流，并带正确文件名和内容类型。

agent-dialog：

1. 空目录首次同步能安装官方 Skill。
2. 本地版本 sha256 一致时跳过下载。
3. 服务端发布新版本后，下一次同步能下载并原子替换。
4. sha256 不匹配、下载失败、解压失败都保留旧版本。

## 15. 实施拆分建议

1. control-plane 数据库 migration：新增 `vw_skills`、`vw_skill_versions`、`vw_skill_artifacts`。
2. control-plane storage 抽象与 S3-compatible provider。
3. Skill 包解析、manifest 提取和 zip 安全校验。
4. `SkillController` 管理端接口。
5. agent-dialog 下载解析接口。
6. agent-dialog 本地 Skill registry、下载、校验、原子安装。
7. smoke runbook 和 README 索引更新。

