# Agent Dialog Skills Center 设计

日期：2026-05-15  
状态：设计已确认，待实施
关联模块：`apps/control-plane`、`apps/agent-dialog`、`apps/web`、`docs/runbooks`
参考项目：`/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub`

关联参考图：

- `docs/assets/web/2026-05-15-agent-dialog-skill-list-mockup.svg`：agent-dialog 技能列表弹窗效果稿，覆盖来源筛选、分类筛选、添加、已添加和可更新状态。

---

## 1. 背景

`vibe_work` 当前已经形成 Java control-plane、OpenSandbox sandbox、容器内 agent-dialog 和 Web 工作台的最小闭环。随着 agent-dialog 能力增加，需要一个官方 Skills Center 存放、上传、更新和分发本项目认可的 Skill，方便容器内 agent-dialog 在启动或用户触发时拉取最新官方 Skill。

参考 `skills_hub` 时，本项目只保留 Skill 与 Skill Version 管理，不引入审核、AI review、分类标签、仓库绑定、CLI release、安装事件、前台展示站等复杂能力。Skills Center 是 control-plane 的一个轻量子域，不拆独立服务。

## 2. 目标

1. control-plane 新增 `SkillController`，提供 Skill 创建、查询、更新、版本上传、版本发布和制品下载能力。
2. 使用对象存储抽象保存 Skill zip 包，数据库只保存元数据、版本状态、对象 Key 和 sha256。
3. 支持上传新 Skill 版本，支持更新未发布的 draft 版本。
4. agent-dialog 通过 control-plane 拉取官方 Skill 列表、解析目标版本并下载 zip。
5. agent-dialog 对 Web 暴露浏览器 API，用于展示当前有哪些官方 Skill 可用。
6. Web 只调用 agent-dialog，不直接调用 control-plane 的 Skill catalog 接口。
7. Web 通过 agent-dialog 发起添加 Skill，agent-dialog 下载 zip 后解压到 workspace `.skills/`。
8. agent-dialog 在 `.agent-state` 保存已安装 Skill 配置，并通过统一 runtime config 同步接口同步到 control-plane 数据库。
9. agent-dialog 在 `.skills/index.yml` 维护已安装 Skill 索引，方便 agent 读取当前可用 Skill。
10. agent-dialog 维护通用 workspace 运行时系统提示词 Markdown 文件，不修改用户项目已有 `AGENTS.md`、`CLAUDE.md` 或业务代码。
11. 运行时系统提示词 Markdown 文件的完整内容通过统一 runtime config 同步到 control-plane 数据库。
12. 发布版本只做静态解析和基础安全校验，不进入审核流。
13. 已发布版本不可覆盖，避免容器内更新结果不可复现。
14. 第一版只服务本项目官方 Skill，不做公开市场和多租户治理。

## 3. 非目标

1. 不实现审核、驳回、AI review、人工审批队列。
2. 不实现多级分类、自由标签、评分、评论、公开展示站；第一版只保留一个最小 Skill 分类表。
3. 不实现 repository binding、规则包同步、CLI 二进制分发。
4. 不执行包内 `scripts/`、`src/`、`dist/` 或任何可执行内容。
5. 不由 control-plane 进入 sandbox 文件系统安装 Skill。
6. 不把 Skill 包内容保存进数据库。
7. 不把对象存储密钥硬编码进仓库；只允许环境变量或 Kubernetes Secret 注入。
8. 第一版 Web 不直接上传 Skill 包，也不直接写 `.skills` 或 `.agent-state`。
9. 第一版不做 Skill 禁用、卸载、批量安装和自动更新；这些需要后续单独设计。
10. 社区 Skill 第一版仍只作为文档和工作流被 agent 读取，不执行包内脚本或二进制。
11. 不修改、追加或生成项目根目录 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml`、`.claude/` 等用户业务配置文件。
12. 不把运行时系统提示词拆成多个 provider 专属文件；第一版只生成一个通用 Markdown 文件，由 agent-dialog 按 provider 适配注入。

## 4. 模块边界

```text
control-plane
  = Skill registry + Skill version metadata + Aliyun OSS object storage + internal download API
  = 接收 agent-dialog runtime config 同步后的已安装 Skill 配置

agent-dialog
  = Web browser API + control-plane Skill catalog client
  = 拉取官方 Skill registry + 下载 zip + sha256 校验 + 容器内原子安装/更新
  = 写入 .skills/index.yml + .agent-state/skills/registry.lock.json + runtime config sync
  = 写入 .agent-state/agent-instructions/workspace-system-prompt.md，并将完整 Markdown 同步到 control-plane

web
  = 调用 agent-dialog 展示和添加当前可用 Skill，不直连 control-plane Skill 接口

OpenSandbox
  = sandbox 生命周期和容器执行层，不承载 Skill registry 事实源
```

control-plane 只负责提供官方 Skill 事实源、下载入口和持久化后的安装配置，不进入 sandbox 文件系统安装 Skill。agent-dialog 是 `.skills` 目录和 `.agent-state/skills` 本地状态的唯一写入者。

Web 展示链路固定为：

```text
Web 技能弹窗
  -> agent-dialog GET /v1/skills
    -> control-plane GET /agent-dialog/skills
      -> vw_skills / vw_skill_versions / vw_skill_artifacts
```

这样 Web 始终只依赖 sandbox 暴露的 agent-dialog browser API。control-plane 的 Skill catalog 是 agent-dialog 的上游内部能力，不作为工作台浏览器侧长期契约。

Web 添加链路固定为：

```text
Web 技能弹窗点击添加
  -> agent-dialog POST /v1/skill/{skillCode}/install
    -> control-plane GET /agent-dialog/skill/{skillCode}/resolve
    -> control-plane GET /agent-dialog/skill/artifact/{artifactId}/download
    -> agent-dialog 解压到 .skills/<skillCode>/
    -> agent-dialog 写 .skills/index.yml
    -> agent-dialog 写 .agent-state/skills/registry.lock.json
    -> agent-dialog 重建 .agent-state/agent-instructions/workspace-system-prompt.md
    -> agent-dialog 通过 runtime config sync 同步 skill.installation 到 control-plane
    -> agent-dialog 通过 runtime config sync 同步 agent.system_prompt 到 control-plane
```

## 5. 命名约定

领域对象统一使用单数：

| 类型 | 命名 |
|---|---|
| Controller | `SkillController` |
| Service | `SkillService` |
| 主实体 | `Skill` |
| 版本实体 | `SkillVersion` |
| 制品实体 | `SkillArtifact` |
| 分类实体 | `SkillCategory` |
| 来源枚举 | `SkillSourceType` |
| 管理端基础路径 | `/skill` |
| control-plane 给 agent-dialog 的列表路径 | `/agent-dialog/skills` |
| agent-dialog 给 Web 的列表路径 | `/v1/skills` |
| agent-dialog 给 Web 的安装路径 | `/v1/skill/{skillCode}/install` |

接口命名规则：

1. 管理端操作 Skill 资源族时使用 `/skill`。
2. 单个 Skill 使用 `/skill/{skillCode}`。
3. Skill 版本使用 `/skill/{skillCode}/version` 和 `/skill/{skillCode}/version/{versionName}`。
4. agent-dialog 从 control-plane 获取集合时使用 `/agent-dialog/skills`，解析和下载单个目标时使用 `/agent-dialog/skill/...`。
5. Web 从 agent-dialog 获取集合时使用 `/v1/skills`，保持和 agent-dialog 现有 browser API 风格一致。
6. Web 通过 agent-dialog 安装单个 Skill 时使用 `/v1/skill/{skillCode}/install`。

## 6. 数据模型

### 6.1 枚举：`SkillSourceType`

Skill 来源第一版只允许两种：

| 枚举值 | 展示名 | 含义 |
|---|---|---|
| `official` | 官方 | 本项目维护、默认可信的官方 Skill |
| `community` | 社区 | 用户或社区贡献后由本地管理员录入的 Skill |

保存规则：

1. 数据库字段使用 `source_type`。
2. Java 枚举建议命名为 `SkillSourceType`。
3. API 入参和出参使用 `sourceType`。
4. 第一版不做复杂来源审核，`community` 只表示来源归类，不代表自动开放执行权限。

### 6.2 `vw_skill_categories`

保存 Skill 分类。第一版只内置两类，不做多级分类。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `category_code` | 稳定机器名 |
| `display_name` | 展示名 |
| `description` | 分类说明 |
| `sort_order` | 展示排序 |
| `enabled` | 是否启用 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

内置种子数据：

| `category_code` | `display_name` | `description` | `sort_order` |
|---|---|---|---:|
| `integration_service` | 集成服务 | 对接外部服务、平台能力、API 和数据源的 Skill | 10 |
| `development_feature` | 开发功能 | 辅助代码生成、项目维护、调试和工程化开发的 Skill | 20 |

约束：

1. `category_code` 全局唯一。
2. `vw_skills.category_id` 必须引用启用中的分类。
3. 第一版不允许用户通过 Web 自由创建分类；分类维护走管理端或 migration 种子数据。

### 6.3 `vw_skills`

保存 Skill 主数据和当前 latest 发布版本。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `skill_code` | 稳定机器名，只允许小写字母、数字、短横线 |
| `display_name` | 展示名，可使用中文 |
| `description` | 简短说明 |
| `content` | 从 `SKILL.md` 或 README 提取的当前说明正文 |
| `source_type` | Skill 来源，枚举 `official`、`community` |
| `category_id` | 所属 Skill 分类 |
| `status` | `draft`、`active`、`archived` |
| `latest_version_id` | 当前已发布 latest 版本 ID |
| `latest_version_name` | 当前已发布 latest 语义化版本 |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

约束：

1. `skill_code` 全局唯一。
2. `source_type` 只能是 `official` 或 `community`。
3. `category_id` 必须指向 `vw_skill_categories`。
4. 只有 `active` 且存在 published 版本的 Skill 会进入 agent-dialog 可拉取列表。

### 6.4 `vw_skill_versions`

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

### 6.5 `vw_skill_artifacts`

保存 Skill 包制品在对象存储中的位置。

| 字段 | 含义 |
|---|---|
| `id` | 自增主键 |
| `skill_id` | 所属 Skill |
| `skill_version_id` | 所属 SkillVersion |
| `artifact_kind` | 第一版固定 `package` |
| `provider` | 对象存储 provider，第一版固定 `aliyun_oss` |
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

第一版实现按对象存储抽象落地，但 provider 固定为阿里云 OSS。保留 `SkillObjectStorage` 抽象是为了避免业务层直接依赖 OSS SDK；第一版不实现 S3/MinIO、本地文件系统或其它云厂商 provider。

建议配置：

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

运行规则：

1. `provider` 第一版只接受 `aliyun_oss`。
2. 阿里云 AccessKey 只允许来自环境变量或 Kubernetes Secret。
3. control-plane 代理下载 zip，不把 OSS 签名 URL 或长期凭证返回给 agent-dialog / Web。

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
9. 社区 Skill 包允许上传和安装，但不会获得额外执行能力；包内脚本只作为文件保存，不被 agent-dialog 执行。
10. zip 解压后允许存在单根目录，也允许文件直接位于 zip 根目录；agent-dialog 安装时必须归一化为 `.skills/<skillCode>/`，避免出现 `.skills/<skillCode>/<skillCode>-0.1.0/SKILL.md` 这类多余层级。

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
  "description": "维护项目记忆文档的官方 Skill",
  "sourceType": "official",
  "categoryCode": "development_feature"
}
```

规则：

1. `skillCode` 创建后不可修改。
2. 新 Skill 默认 `draft`，发布第一个版本后变为 `active`。
3. `sourceType` 不传时默认 `official`。
4. `categoryCode` 必须是已启用分类，第一版只允许 `integration_service` 或 `development_feature`。

### 9.2 查询 Skill 列表

```text
GET /skill?page=1&size=20&keyword=memory&status=active&sourceType=official&categoryCode=development_feature
```

返回列表包含 `skillCode`、`displayName`、`description`、`sourceType`、`category`、`status`、`latestVersionName`、`updatedAt`。

### 9.3 查询单个 Skill

```text
GET /skill/{skillCode}
```

返回 Skill 基础信息、版本摘要和当前 active artifact 摘要。

### 9.4 更新 Skill 基础信息

```text
PUT /skill/{skillCode}
```

允许更新 `displayName`、`description`、`sourceType`、`categoryCode`、`status`。`status=archived` 后不再进入 agent-dialog 列表，但历史版本仍可保留。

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

## 10. 运行期 Skill Catalog API

运行期分成两组接口：

1. control-plane 内部接口：给 agent-dialog 使用，返回官方 Skill catalog 和下载目标。
2. agent-dialog browser API：给 Web 使用，返回展示所需的可用 Skill 列表。

### 10.1 control-plane 内部接口：拉取可用 Skill 列表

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
      "sha256": "...",
      "sourceType": "official",
      "category": {
        "categoryCode": "development_feature",
        "displayName": "开发功能"
      },
      "enabled": true,
      "installed": true,
      "installedVersionName": "0.1.0",
      "updateAvailable": false,
      "installStatus": "installed"
    }
  ]
}
```

规则：

1. 只返回 `active Skill + published latest version + active package`。
2. 不返回对象存储长期凭证。
3. 字段控制在展示和后续 resolve 所需的最小集合。
4. control-plane 返回结构仍包裹在 `ResultData<SkillCatalogView>` 中。

### 10.2 control-plane 内部接口：解析下载目标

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

### 10.3 control-plane 内部接口：下载制品

```text
GET /agent-dialog/skill/artifact/{artifactId}/download
```

返回 zip 二进制流，`Content-Disposition` 使用原始文件名。下载前必须再次确认 artifact、version、skill 都处于可下载状态。

### 10.4 agent-dialog browser API：展示可用 Skill

```text
GET /v1/skills
```

职责：

1. 由 Web 工作台调用。
2. agent-dialog 读取自身配置中的 control-plane base URL。
3. agent-dialog 调用 control-plane `GET /agent-dialog/skills`。
4. agent-dialog 去掉 `ResultData` 包装，归一化为 Web 可直接使用的 catalog。
5. control-plane 不可用时，agent-dialog 返回明确错误或空 catalog 状态，Web 展示错误态或空态。

返回：

```json
{
  "skills": [
    {
      "skillCode": "project-memory-manager",
      "displayName": "Project Memory Manager",
      "description": "维护项目记忆文档的官方 Skill",
      "latestVersionName": "0.1.0",
      "sha256": "...",
      "sourceType": "official",
      "category": {
        "categoryCode": "development_feature",
        "displayName": "开发功能"
      },
      "enabled": true,
      "installed": true,
      "installedVersionName": "0.1.0",
      "updateAvailable": false,
      "installStatus": "installed"
    }
  ],
  "source": "control_plane"
}
```

安装状态字段由 agent-dialog 根据 `.agent-state/skills/registry.lock.json` 和 control-plane latest catalog 合并生成：

| 字段 | 含义 |
|---|---|
| `installed` | 当前 sandbox 是否已安装该 Skill |
| `installedVersionName` | 已安装版本；未安装时为空 |
| `updateAvailable` | 已安装版本 sha256 或版本落后于 latest 时为 true |
| `installStatus` | `not_installed`、`installed`、`update_available`、`degraded` |

错误策略：

1. agent-dialog 未配置 control-plane catalog 时，返回 `200`、`skills=[]`、`source=unconfigured` 和简短 `message`。
2. control-plane 返回 4xx/5xx 时，agent-dialog 返回 `502`，错误码建议为 `control_plane_skill_catalog_failed`。
3. 单个 Skill 字段缺失时，agent-dialog 丢弃该条并保留其它合法条目。
4. agent-dialog 不缓存失败结果；后续 Web 重试会重新请求 control-plane。

配置建议：

```env
CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080
CONTROL_PLANE_SKILL_CATALOG_TIMEOUT_MS=3000
CONTROL_PLANE_CALLBACK_TOKEN=<optional-internal-token>
```

`CONTROL_PLANE_CALLBACK_TOKEN` 可复用为 agent-dialog 调 control-plane 内部接口的 Bearer token；第一版本地 fake 模式可为空。

### 10.5 Web 展示入口

Web 在聊天输入栏底部工具区增加“技能”图标按钮。点击后打开弹窗或面板，调用 `GET /v1/skills` 并展示列表。

展示内容：

1. Skill 展示名。
2. 描述。
3. latest 版本。
4. 来源：官方或社区。
5. 分类：集成服务或开发功能。
6. 加载态、错误态、空态。

第一版交互边界：

1. 未安装 Skill 展示“添加”按钮。
2. 已安装且 sha256 一致的 Skill 展示“已添加”。
3. 已安装但服务端 latest sha256 不一致的 Skill 展示“可更新”；第一版可以复用添加接口执行覆盖安装。
4. 弹窗不提供上传、禁用、卸载和批量安装。
5. 社区 Skill 必须展示“社区”来源标记，避免用户误认为它是官方默认能力。

### 10.6 agent-dialog browser API：添加 Skill

```text
POST /v1/skill/{skillCode}/install
```

请求：

```json
{
  "version": "0.1.0"
}
```

`version` 可选；为空时安装 control-plane latest。该接口由 Web 调用，也可由 agent-dialog 内部命令处理器复用。

执行流程：

1. agent-dialog 调用 control-plane `GET /agent-dialog/skill/{skillCode}/resolve?version=...`。
2. 若本地 `.agent-state/skills/registry.lock.json` 已记录同 `skillCode + versionName + sha256`，直接返回 `installed=false`、`reason=already_installed`。
3. agent-dialog 下载 zip 到 `.agent-state/skills/tmp/`。
4. 校验 sha256。
5. 安全解压到临时目录，执行 Zip Slip、路径长度、文件数量和单文件大小校验。
6. 原子替换 `.skills/<skillCode>/`。
7. 写入 `.agent-state/skills/registry.lock.json`。
8. 重建 `.skills/index.yml`。
9. 通过统一 runtime config sync 将安装配置同步到 control-plane。

返回：

```json
{
  "skillCode": "project-memory-manager",
  "versionName": "0.1.0",
  "sha256": "...",
  "installed": true,
  "installPath": ".skills/project-memory-manager",
  "indexPath": ".skills/index.yml",
  "sync": {
    "status": "synced"
  }
}
```

失败策略：

1. resolve 失败时不修改本地状态。
2. 下载失败时保留旧版本。
3. sha256 不匹配时删除临时文件并返回错误。
4. 解压或替换失败时保留旧版本。
5. runtime config 同步失败不回滚本地安装，但返回 `sync.status=failed`，并在 `.agent-state` 记录失败原因，允许后续手动重试。
6. `registry.lock.json` 和 `.skills/index.yml` 只在目录原子替换完成后更新，避免出现半安装状态。

## 11. agent-dialog 安装与更新策略

agent-dialog 侧建议目录：

```text
.agent-state/
  agent-instructions/
    workspace-system-prompt.md
    manifest.json
  skills/
    registry.lock.json
    sync-state.json
    tmp/
.skills/
  index.yml
  <skillCode>/
    SKILL.md
    ...
```

Git ignore 规则：

1. `.skills/` 默认加入 workspace `.gitignore`。
2. `.agent-state/` 继续保持 ignore。
3. agent-dialog 的 workspace ensure 流程需要补齐 `.skills/` 和 `.agent-state/` 两条规则。
4. 如果 `.skills/` 已经被 Git 跟踪，第一版只在 Web / agent-dialog 状态中提示风险，不自动执行 `git rm --cached`。

更新流程：

1. agent-dialog 调用 control-plane `GET /agent-dialog/skills` 获取官方 Skill 列表。
2. 对比本地 `registry.lock.json` 中的 `skillCode/versionName/sha256`。
3. 需要安装或更新时调用 resolve。
4. 下载 zip 到临时目录。
5. 校验 sha256。
6. 做 Zip Slip 安全解压。
7. 解压到临时目录后原子替换 `.skills/<skillCode>/`。
8. 更新 `registry.lock.json`。
9. 重建 `.skills/index.yml`。
10. 重建 `.agent-state/agent-instructions/workspace-system-prompt.md`。
11. 通过 runtime config sync 同步安装配置和系统提示词到 control-plane。

解压根目录归一化规则：

1. 如果 zip 内有唯一根目录，安装时去掉该根目录，将其内容放入 `.skills/<skillCode>/`。
2. 如果 zip 内文件直接位于根目录，直接解压到 `.skills/<skillCode>/`。
3. 解压结果必须保证主入口位于 `.skills/<skillCode>/SKILL.md`、`.skills/<skillCode>/skill.yaml` 或 `.skills/<skillCode>/README.md` 之一。
4. 禁止写入 `.skills/<otherSkillCode>/`、workspace 其它目录或绝对路径。
5. 临时目录校验完成后再原子替换目标目录。

回滚规则：

1. 安装新版本前保留旧目录和旧 registry。
2. 下载、sha256、解压、入口校验或原子替换任一步失败，都保留旧版本。
3. 只有原子替换成功后才更新 `registry.lock.json`、`.skills/index.yml` 和 runtime config。
4. 如果 index 写入失败，使用 registry 重建 index；如果仍失败，安装响应返回 `installStatus=degraded`。

`.agent-state/skills/registry.lock.json` 保存机器可复现的安装事实：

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
      "artifactId": 1001,
      "sha256": "...",
      "installPath": ".skills/project-memory-manager",
      "entryPath": ".skills/project-memory-manager/SKILL.md",
      "source": "control_plane",
      "installedAt": "2026-05-15T10:00:00.000Z"
    }
  ]
}
```

`.skills/index.yml` 是给 agent 读取的轻量索引，不保存下载 URL、artifactId 或同步状态等内部实现字段：

```yaml
schemaVersion: 1
generatedAt: "2026-05-15T10:00:00.000Z"
skills:
  - skillCode: project-memory-manager
    displayName: Project Memory Manager
    description: 维护项目记忆文档的官方 Skill
    sourceType: official
    category:
      categoryCode: development_feature
      displayName: 开发功能
    versionName: 0.1.0
    entryPath: .skills/project-memory-manager/SKILL.md
```

除你给出的 `skillCode`、`displayName`、`description` 外，建议额外保留：

1. `versionName`：agent 和用户能判断当前使用的版本。
2. `entryPath`：agent 可以直接定位 `SKILL.md`。
3. `generatedAt`：排查索引是否刷新。
4. `sourceType`：agent 可区分官方和社区 Skill 的可信来源。
5. `category`：agent 可按“集成服务 / 开发功能”理解 Skill 用途。

`sha256`、`artifactId`、`installedAt` 更适合留在 `.agent-state/skills/registry.lock.json`，避免 agent 面向任务时读取到过多平台内部字段。

### 11.1 workspace 运行时系统提示词

agent-dialog 第一版不修改用户项目已有的 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml`、`.claude/` 或业务代码。为了让 Codex 和 Claude 都能知道 workspace 内存在平台运行时能力，agent-dialog 在 `.agent-state` 下维护一个通用 Markdown 文件：

```text
.agent-state/agent-instructions/workspace-system-prompt.md
```

该文件是 agent-dialog 生成的 workspace 运行时系统提示词，不是用户项目文档。Skill discovery 只是其中一个段落来源，后续还可以加入 MCP、运行时能力、项目偏好、平台约束等其它类型提示词。第一版只生成一个文件，避免后续多 provider 多文件造成状态分裂。

建议内容：

```md
# Workspace Runtime Instructions

## Workspace Skills

当前 workspace 可能安装了本地 Skills。

- Skill 索引文件：`.skills/index.yml`
- Skill 根目录：`.skills/<skillCode>/`
- 当用户任务需要某个 Skill 时，先读取 `.skills/index.yml`，再读取对应 `entryPath` 的 `SKILL.md`
- 不要执行 Skill 包内脚本或二进制
```

生成规则：

1. 文件路径固定为 `.agent-state/agent-instructions/workspace-system-prompt.md`。
2. 文件内容由 agent-dialog 根据本地 runtime 状态生成，第一版至少包含 `Workspace Skills` 段落。
3. 文件写入 `.agent-state`，不进入 Git。
4. 文件内容不包含对象存储密钥、下载 URL、用户 Token 或 provider API key。
5. Codex provider 启动或发起 turn 时，通过 `developer_instructions` 或等价参数追加该文件内容。
6. Claude provider 启动时，通过 `--append-system-prompt-file` 或 SDK `systemPrompt.append` 追加该文件内容。
7. 如果文件缺失，agent-dialog 启动和 Skill 安装成功后都可以重新生成。
8. 如果 `.skills/index.yml` 缺失，系统提示词仍可生成，但只提示索引路径，不内联具体 Skill 清单。

为了方便排查和恢复，agent-dialog 可同时维护一个轻量 manifest：

```json
{
  "schemaVersion": 1,
  "promptFile": ".agent-state/agent-instructions/workspace-system-prompt.md",
  "contentSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "sections": [
    {
      "sectionKey": "workspace-skills",
      "title": "Workspace Skills",
      "source": "skill_center"
    }
  ],
  "updatedAt": "2026-05-15T10:00:00.000Z"
}
```

manifest 只保存摘要和 section 元数据；Markdown 文件才是 provider 注入的事实内容。

### 11.2 workspace 系统提示词同步到 control-plane

系统提示词复用现有 runtime config 同步链路，同步时必须保存 Markdown 文件完整内容，确保 control-plane 数据库中可以恢复、审计和排查 agent-dialog 实际注入了什么提示。

同步为一条 runtime config：

```json
{
  "configType": "agent.system_prompt",
  "configData": {
    "configKey": "workspace-system-prompt",
    "promptFile": ".agent-state/agent-instructions/workspace-system-prompt.md",
    "content": "# Workspace Runtime Instructions\n\n## Workspace Skills\n\n当前 workspace 可能安装了本地 Skills。\n\n- Skill 索引文件：`.skills/index.yml`\n- Skill 根目录：`.skills/<skillCode>/`\n- 当用户任务需要某个 Skill 时，先读取 `.skills/index.yml`，再读取对应 `entryPath` 的 `SKILL.md`\n- 不要执行 Skill 包内脚本或二进制\n",
    "contentSha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "sections": [
      {
        "sectionKey": "workspace-skills",
        "title": "Workspace Skills",
        "source": "skill_center"
      }
    ],
    "updatedAt": "2026-05-15T10:00:00.000Z"
  },
  "restorePolicy": "sandbox_local"
}
```

同步规则：

1. `configType` 固定为 `agent.system_prompt`。
2. `configKey` 固定为 `workspace-system-prompt`。
3. `configData.content` 保存 Markdown 文件完整内容。
4. 每次系统提示词文件变化后，agent-dialog 调用统一 runtime config sync。
5. control-plane 数据库中的该 config 是“该项目最近一次同步到的 workspace 运行时系统提示词全文”。
6. sandbox 重建后，若 `.agent-state` 持久化存在，以本地文件为准重新同步；若本地文件缺失，可由 control-plane runtime config 恢复该文件。

### 11.3 已安装 Skill 同步到 control-plane

安装配置复用现有 runtime config 同步链路，不新增专用安装回调。

每个已安装 Skill 同步为一条 runtime config：

```json
{
  "configType": "skill.installation",
  "configData": {
    "configKey": "project-memory-manager",
    "skillCode": "project-memory-manager",
    "displayName": "Project Memory Manager",
    "description": "维护项目记忆文档的官方 Skill",
    "sourceType": "official",
    "category": {
      "categoryCode": "development_feature",
      "displayName": "开发功能"
    },
    "versionName": "0.1.0",
    "artifactId": 1001,
    "sha256": "...",
    "installPath": ".skills/project-memory-manager",
    "entryPath": ".skills/project-memory-manager/SKILL.md",
    "source": "control_plane",
    "installedAt": "2026-05-15T10:00:00.000Z"
  },
  "restorePolicy": "sandbox_local"
}
```

同步规则：

1. `configKey` 固定为 `skillCode`。
2. 每次安装或覆盖安装后，agent-dialog 调用统一 runtime config sync。
3. control-plane 数据库中的 runtime config 是“该项目最近一次同步到的已安装 Skill 事实”，不是安装动作日志。
4. 若 sandbox 重建且 `.skills` 来自持久化卷，agent-dialog 启动后可根据 `.agent-state/skills/registry.lock.json` 重新同步一次。
5. 若 `.agent-state` 与 `.skills/index.yml` 不一致，以 `.agent-state/skills/registry.lock.json` 为准重建 index。

### 11.4 agent-dialog 启动恢复

agent-dialog 启动或 session 恢复时检查 Skill 本地状态：

1. `registry.lock.json` 存在但 `.skills/index.yml` 缺失：根据 registry 重建 index。
2. `registry.lock.json` 存在但某个 `.skills/<skillCode>/` 缺失：该 Skill 标记为 `degraded`，Web 展示“需要重新添加”。
3. `.skills/index.yml` 存在但 registry 缺失：不信任 index，Web 展示空安装状态，并提示可重新添加。
4. `.agent-state/skills/sync-state.json` 中存在同步失败记录：允许用户或 agent-dialog 后台触发 runtime config 重新同步。
5. registry 与 control-plane latest sha256 不一致：`GET /v1/skills` 返回 `updateAvailable=true` 和 `installStatus=update_available`。
6. `.agent-state/agent-instructions/workspace-system-prompt.md` 缺失：根据当前 runtime 状态重新生成并同步。
7. control-plane 中存在 `agent.system_prompt` 但本地文件缺失：sandbox 恢复时可按 runtime config 的 `content` 重写本地 Markdown 文件。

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
7. `.skills/index.yml` 只保存 agent 需要读取的非敏感字段。
8. `.agent-state/skills/registry.lock.json` 不保存对象存储凭证和长期下载 URL。
9. `.skills/` 必须被 workspace `.gitignore` 忽略，避免安装的 Skill 污染用户业务代码提交。
10. 社区 Skill 在 Web 中必须显示来源标记；第一版不因为 `sourceType=community` 额外开放脚本执行能力。
11. agent-dialog 不修改用户项目已有的 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml` 或 `.claude/`。
12. `.agent-state/agent-instructions/workspace-system-prompt.md` 必须只包含平台运行时提示，不保存密钥、Token 或长期下载地址。
13. `agent.system_prompt` runtime config 会保存 Markdown 全文，写入前必须确认内容不含对象存储凭证和 provider API key。

## 14. 测试与验收

control-plane：

1. `POST /skill` 能创建 Skill，重复创建返回冲突错误。
2. 创建 Skill 时 `sourceType` 只允许 `official` 或 `community`。
3. 创建 Skill 时 `categoryCode` 只允许已启用分类，第一版内置 `integration_service` 和 `development_feature`。
4. `POST /skill/{skillCode}/version` 能上传 zip、生成 sha256、写入对象存储和数据库。
5. draft 版本可通过 `upsertDraft=true` 替换包，published 版本不可覆盖。
6. `POST /skill/{skillCode}/version/{versionName}/publish` 能更新 Skill latest。
7. `GET /agent-dialog/skills` 只返回 active + published + active package 的 Skill，并包含来源和分类。
8. `resolve` 默认返回 latest，指定版本时返回对应 published 版本。
9. `download` 返回 zip 流，并带正确文件名和内容类型。
10. 阿里云 OSS 配置缺失时，Skill 包上传和下载接口返回明确配置错误。

agent-dialog：

1. 空目录首次同步能安装官方 Skill。
2. 本地版本 sha256 一致时跳过下载。
3. 服务端发布新版本后，下一次同步能下载并原子替换。
4. sha256 不匹配、下载失败、解压失败都保留旧版本。
5. `POST /v1/skill/{skillCode}/install` 会更新 `.skills/<skillCode>/`、`.skills/index.yml` 和 `.agent-state/skills/registry.lock.json`。
6. 安装成功后会通过 runtime config sync 同步 `skill.installation` 到 control-plane。
7. runtime config sync 失败时本地安装仍保留，并在响应和 `.agent-state/skills/sync-state.json` 中记录失败原因。
8. `.skills/` 会被写入 `.gitignore`。
9. zip 中无论是否存在单根目录，最终入口都归一化到 `.skills/<skillCode>/`。
10. `GET /v1/skills` 直接返回 `installed`、`installedVersionName`、`updateAvailable` 和 `installStatus`。
11. 安装或启动恢复后会生成 `.agent-state/agent-instructions/workspace-system-prompt.md`。
12. 系统提示词 Markdown 全文会以 `configType=agent.system_prompt` 同步到 control-plane。
13. Codex / Claude 启动或发起任务时使用该 Markdown 作为运行时附加提示，不依赖项目根 `AGENTS.md` 或 `CLAUDE.md`。

Web：

1. 技能弹窗通过 agent-dialog `GET /v1/skills` 展示可用 Skill。
2. 点击添加时调用 agent-dialog `POST /v1/skill/{skillCode}/install`。
3. 安装成功后对应 Skill 展示为“已添加”。
4. 有新版本时对应 Skill 展示为“可更新”。
5. 安装失败时展示错误，不直接调用 control-plane。

## 15. 实施拆分建议

1. control-plane 数据库 migration：新增 `vw_skill_categories`、`vw_skills`、`vw_skill_versions`、`vw_skill_artifacts`，并写入两条分类种子数据。
2. control-plane storage 抽象与 Aliyun OSS provider。
3. Skill 包解析、manifest 提取和 zip 安全校验。
4. `SkillController` 管理端接口。
5. control-plane 给 agent-dialog 的 catalog、resolve 和 download 接口。
6. agent-dialog `GET /v1/skills` catalog 代理接口。
7. agent-dialog `POST /v1/skill/{skillCode}/install` 安装接口。
8. agent-dialog 本地 `.skills`、`.skills/index.yml`、`.agent-state/skills` registry、下载、校验、原子安装。
9. agent-dialog 生成 `.agent-state/agent-instructions/workspace-system-prompt.md`，并将 Markdown 全文同步为 `agent.system_prompt`。
10. agent-dialog 通过 runtime config sync 同步 `skill.installation`。
11. Web 技能弹窗展示和添加按钮。
12. smoke runbook 和 README 索引更新。
