# Workspace Preview Skill 与预览设置页设计

日期：2026-05-15  
状态：设计草案，待用户审阅  
关联模块：`apps/web`、`apps/agent-dialog`、`apps/control-plane`  
关联上级设计：

- `docs/superpowers/specs/2026-05-12-workspace-tooling-overview-design.md`：Workspace 工具体系总览设计。
- `docs/superpowers/specs/2026-05-15-agent-dialog-skills-center-design.md`：Agent Dialog Skills Center 设计。
- `docs/protocols/skill-center.md`：Skill Center 当前协议。

---

## 1. 背景

当前工作台已经有预览页、终端、文件、版本控制和 Skill Center 第一版链路。继续设计预览模块时，不能把复杂项目识别、启动命令推断、依赖环境判断、运行失败修复和长期监管都堆到 Web 设置项里。正确边界是：

1. `workspace-preview` Skill 负责指导 AI 怎么识别、运行、验证、监管和修复 workspace 项目。
2. 预览设置页负责展示和编辑 AI 生成的结构化 Run Profile。
3. `agent-dialog` 负责在 sandbox 内保存 Run Profile、管理进程、采集日志、健康检查和端口状态。
4. `control-plane` 继续只负责 sandbox 生命周期和 OpenSandbox endpoint，不进入项目扫描和命令运行细节。

本设计承接用户确认的页面方向：左侧选择运行目标，中间编辑配置，右侧展示运行状态。

## 2. 目标

1. 新增官方 Skill：`workspace-preview`。
2. `workspace-preview` 不只做初始化，还负责运行期间监管、重启、失败诊断和配置更新。
3. 预览设置页以 Run Profile 为核心对象，一个 workspace 可有多个 profile。
4. AI 通过 `workspace-preview` 生成、验证和维护 `.agent-state/run-profiles/index.json`。
5. 用户可手动覆盖 AI 识别出的运行环境、命令、环境变量、端口、健康检查和监管策略。
6. 预览页提供 `生成启动配置`、`编辑`、`刷新`、`重启` 和 `让 AI 诊断` 等入口。
7. 运行、验证、修复过程复用当前 AI 对话 session，步骤作为普通聊天消息逐条可见。
8. 长期运行模式支持进程退出自动重启、文件变更后重新部署或提示重新验证。
9. 所有 AI 修改代码或配置的动作必须进入 Git 可见变更，并在最终摘要中说明。

## 3. 非目标

1. 不把预览设置页做成完整 PaaS、CI/CD 或部署平台。
2. 不在第一版实现复杂多租户权限、团队审批和生产级 Secret Vault。
3. 不让 Web 直接执行命令或读取本地日志；运行行为由 agent-dialog 承载。
4. 不让 control-plane 代理 workspace 命令、文件扫描、日志流或健康检查。
5. 不默认静默执行数据库 migration、外部破坏性命令或不可逆操作。
6. 不在第一版实现完整 service mesh、依赖容器编排和资源限额调度。

## 4. 核心概念

### 4.1 Workspace Preview Skill

Skill 名称：

```yaml
name: workspace-preview
description: Use when a workspace project needs to be run, previewed, monitored, restarted, repaired, or given reusable run profiles, especially for repositories with multiple frontend, backend, docs, worker, or dependency services.
```

定位：工作空间项目运行与预览监管 Skill。

它指导 AI 做五类任务：

| 阶段 | 作用 |
|---|---|
| `analyze` | 扫描项目结构、技术栈、子项目、依赖环境和可运行目标。 |
| `plan` | 生成或更新 Run Profiles。 |
| `run` | 按 profile 安装依赖、启动服务、等待健康检查。 |
| `observe` | 监管进程、日志、端口、健康检查和预览 URL。 |
| `repair` | 运行失败时诊断、修改代码或配置、重新验证。 |

### 4.2 Run Profile

Run Profile 是一个可复用的运行目标配置。例如：

1. `Web 前端`：`frontend`，`apps/web`，端口 `3000`。
2. `API 服务`：`backend`，`apps/api`，端口 `8787`。
3. `Storybook`：`docs`，`packages/ui`，端口 `6006`。
4. `Worker`：`worker`，无预览 iframe，只展示运行状态和日志。

预览设置页不编辑“全局预览配置”，而是编辑一个或多个 Run Profile。

## 5. 页面设计

### 5.0 新标签页入口可见性

`预览` 工具入口依赖 `workspace-preview` Skill。Web 打开新标签页工具总览时，必须先基于当前 session 的 Skill 列表判断是否已安装 `workspace-preview`：

1. 已安装 `workspace-preview`：展示 `预览` 工具入口。
2. 未安装 `workspace-preview`：不展示 `预览` 工具入口。
3. Skill 列表加载中：暂不展示 `预览` 工具入口，可展示工具总览的 loading 状态。
4. Skill Center 未配置或读取失败：不展示 `预览` 工具入口，并在技能中心或工具总览的系统提示区域说明需要先配置或安装 Skill。

这样可以避免用户进入一个无法生成、运行或监管 Run Profile 的预览工具。用户应先通过技能中心安装 `workspace-preview`，安装完成后工具总览重新拉取 Skill 状态并显示 `预览` 入口。

### 5.1 总体布局

预览设置页采用三栏：

```text
┌───────────────┬──────────────────────────────┬──────────────────┐
│ 运行目标列表   │ 当前 Profile 配置表单          │ 运行状态与诊断     │
│ Run Profiles  │ Environment / Commands / Env │ Preview / Logs    │
└───────────────┴──────────────────────────────┴──────────────────┘
```

### 5.2 左侧：运行目标

左侧展示当前 workspace 的 Run Profile 列表：

1. profile 名称。
2. 类型：`frontend`、`backend`、`docs`、`worker`、`database`、`custom`。
3. 工作目录。
4. 状态：`running`、`stopped`、`starting`、`failed`、`waiting`。
5. 是否主预览。
6. `让 AI 重新分析` 按钮。
7. `添加自定义 profile` 按钮。

第一版允许用户新增自定义 profile，但不做复杂模板市场。

### 5.3 中间：Profile 配置

中间为当前 profile 的配置表单，分为六组。

#### 5.3.1 基础信息

| 字段 | 说明 |
|---|---|
| `name` | 展示名，例如 `Web 前端`。 |
| `type` | profile 类型。 |
| `cwd` | 相对 workspace root 的工作目录。 |
| `primaryPreview` | 是否作为预览页默认展示目标。 |
| `description` | 给用户和 AI 看的一句话说明。 |

#### 5.3.2 运行环境

| 字段 | 说明 |
|---|---|
| `runtimeRequirements.node` | Node.js 版本。 |
| `runtimeRequirements.packageManager` | `pnpm`、`npm`、`yarn`、`bun`。 |
| `runtimeRequirements.java` | Java 版本，例如 `17`、`21`。 |
| `runtimeRequirements.python` | Python 版本。 |
| `runtimeRequirements.go` | Go 版本。 |
| `runtimeRequirements.systemPackages` | 系统依赖，例如 `chromium`、`ffmpeg`。 |
| `runtimeRequirements.detectCommand` | 可选环境检测命令。 |

这些字段默认由 AI 填充；用户只在识别错误时覆盖。

#### 5.3.3 命令

| 字段 | 说明 |
|---|---|
| `installCommand` | 安装依赖命令。 |
| `buildCommand` | 构建命令，可为空。 |
| `startCommand` | 启动命令。 |
| `stopCommand` | 停止命令，可为空，默认由 agent-dialog 终止进程。 |
| `preRestartCommand` | 重启前命令，可为空。 |
| `timeouts.installSeconds` | 安装超时。 |
| `timeouts.buildSeconds` | 构建超时。 |
| `timeouts.startSeconds` | 启动超时。 |

启动命令必须支持 `0.0.0.0` 监听。对于前端开发服务器，AI 应优先写入显式 host 和 port。

#### 5.3.4 环境变量

| 字段 | 说明 |
|---|---|
| `env.name` | 环境变量名。 |
| `env.value` | 环境变量值，secret 只保存脱敏展示值或引用。 |
| `env.secret` | 是否敏感。 |
| `env.source` | `ai_detected`、`user`、`runtime_config`、`integration`。 |
| `env.required` | 是否必填。 |
| `envFilePaths` | `.env` 文件路径，例如 `.env.local`、`apps/web/.env`。 |

缺失变量策略第一版固定为：AI 可生成 `.env.example` 或建议用户补充真实值；不得在仓库写入真实 secret。

#### 5.3.5 端口与健康检查

| 字段 | 说明 |
|---|---|
| `ports.containerPort` | 容器内监听端口。 |
| `ports.protocol` | `http`、`https`、`tcp`。 |
| `ports.preview` | 是否暴露为 iframe 预览。 |
| `ports.path` | 默认预览路径。 |
| `portConflictPolicy` | `auto_rewrite_profile`、`ask_user`、`fail`。 |
| `healthCheck.type` | `http`、`tcp`、`command`。 |
| `healthCheck.url` | HTTP 健康检查 URL。 |
| `healthCheck.expectedStatus` | 预期状态码。 |
| `healthCheck.intervalSeconds` | 检查间隔。 |
| `healthCheck.failureThreshold` | 连续失败阈值。 |

`frontend` 和 `docs` 类型默认至少需要一个 `preview=true` 的 HTTP 端口。

#### 5.3.6 监管策略

| 字段 | 说明 |
|---|---|
| `runMode` | `manual` 或 `long_running`。 |
| `autoRestart` | 进程退出后是否自动重启。 |
| `watchChanges` | 是否监听文件变更。 |
| `watchScopes` | 监听范围，默认当前 `cwd`。 |
| `watchDebounceSeconds` | 文件变更防抖时间。 |
| `changeRedeployPolicy` | `auto_redeploy`、`ask_validate`、`ignore`。 |
| `maxRestartAttempts` | 最大连续重启次数。 |
| `failureAction` | `ask_ai_repair`、`stop`、`ask_user`。 |
| `aiRepairPolicy` | `profile_only`、`config_only`、`code_and_config`、`ask_each_change`。 |
| `logRetentionLines` | 日志保留行数。 |

MVP 默认建议：

```text
runMode = manual
autoRestart = false
watchChanges = false
aiRepairPolicy = code_and_config
```

用户打开长期运行后，默认：

```text
runMode = long_running
autoRestart = true
watchChanges = true
changeRedeployPolicy = ask_validate
failureAction = ask_ai_repair
```

### 5.4 右侧：运行状态与诊断

右侧展示由 `workspace-preview` 和 agent-dialog 维护的运行事实：

1. 当前预览 URL。
2. 容器内端口。
3. 依赖服务地址。
4. 进程状态。
5. 最近一次健康检查。
6. 最近验证时间。
7. 最近错误摘要。
8. AI 修改摘要。
9. `让 AI 诊断` 按钮。

如果 profile 失败，右侧不直接弹复杂配置，而是提供诊断入口。点击后在当前对话 session 中发起：

```text
请使用 workspace-preview skill 诊断当前 profile 的运行失败原因。
读取最近日志、健康检查和 Git 变更，必要时修改代码或配置并重新验证。
```

## 6. 数据模型

### 6.1 Run Profiles 文件

agent-dialog 将 profile 保存到：

```text
.agent-state/run-profiles/index.json
```

结构：

```json
{
  "schemaVersion": 1,
  "generatedBy": "workspace-preview",
  "updatedAt": "2026-05-15T00:00:00.000Z",
  "profiles": [
    {
      "profileId": "web",
      "name": "Web 前端",
      "type": "frontend",
      "cwd": "apps/web",
      "primaryPreview": true,
      "runtimeRequirements": {
        "node": "20",
        "packageManager": "pnpm",
        "java": null,
        "python": null,
        "go": null,
        "systemPackages": ["chromium"]
      },
      "installCommand": "pnpm install --frozen-lockfile=false",
      "buildCommand": "pnpm build",
      "startCommand": "pnpm dev --host 0.0.0.0 --port 3000",
      "envFilePaths": ["apps/web/.env.local"],
      "env": [
        {
          "name": "NEXT_PUBLIC_API_URL",
          "value": "http://127.0.0.1:8787",
          "secret": false,
          "source": "ai_detected",
          "required": true
        }
      ],
      "ports": [
        {
          "containerPort": 3000,
          "protocol": "http",
          "preview": true,
          "path": "/"
        }
      ],
      "healthCheck": {
        "type": "http",
        "url": "http://127.0.0.1:3000/",
        "expectedStatus": 200,
        "intervalSeconds": 10,
        "failureThreshold": 3
      },
      "dependencies": [
        {
          "profileId": "api",
          "required": true
        }
      ],
      "runMode": "manual",
      "autoRestart": false,
      "watchChanges": false,
      "watchScopes": ["apps/web"],
      "watchDebounceSeconds": 2,
      "changeRedeployPolicy": "ask_validate",
      "maxRestartAttempts": 3,
      "failureAction": "ask_ai_repair",
      "aiRepairPolicy": "code_and_config",
      "logRetentionLines": 1000,
      "verification": {
        "status": "passed",
        "lastVerifiedAt": "2026-05-15T00:00:00.000Z",
        "previewUrl": "http://127.0.0.1:49231/",
        "message": "启动成功，首页可访问"
      }
    }
  ]
}
```

### 6.2 进程运行状态

agent-dialog 可以将动态运行状态保存到：

```text
.agent-state/run-profiles/runtime-state.json
```

结构：

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-05-15T00:00:00.000Z",
  "processes": [
    {
      "profileId": "web",
      "processId": "run_web_001",
      "status": "running",
      "pid": 1234,
      "startedAt": "2026-05-15T00:00:00.000Z",
      "lastHealthCheck": {
        "status": "passed",
        "checkedAt": "2026-05-15T00:00:30.000Z"
      },
      "previewUrl": "http://127.0.0.1:49231/",
      "recentError": null
    }
  ]
}
```

`index.json` 是配置事实，`runtime-state.json` 是运行事实。Web 同时读取两者，避免把频繁变化的健康检查写回配置文件。

## 7. 生命周期

### 7.1 首次生成

```text
用户点击生成启动配置
  -> Web 向当前 agent-dialog session 发送 workspace-preview analyze/plan 指令
  -> AI 扫描 workspace
  -> AI 在当前对话中说明识别结果和推荐主预览目标
  -> AI 写入 .agent-state/run-profiles/index.json
  -> Web 刷新设置页
```

### 7.2 保存并验证

```text
用户编辑 profile 后点击保存并验证
  -> Web 保存 profile
  -> Web 向当前 session 发送 workspace-preview validate 指令
  -> AI 逐条展示安装、启动、日志、修复和复验步骤
  -> agent-dialog 更新 runtime-state 和 verification
  -> Web 显示预览 URL 与健康状态
```

### 7.3 启动预览

```text
用户点击启动或进入预览页
  -> 若 profile 未运行，agent-dialog 按 startCommand 启动
  -> 等待健康检查
  -> control-plane/OpenSandbox endpoint 解析外部预览 URL
  -> Web iframe 展示主预览
```

### 7.4 长期运行

长期运行开启后：

1. agent-dialog 保持 profile 进程。
2. 进程退出时按 `autoRestart` 和 `maxRestartAttempts` 处理。
3. 文件变更时按 `watchScopes` 和 `watchDebounceSeconds` 聚合事件。
4. 根据 `changeRedeployPolicy` 自动重新部署、提示重新验证或忽略。
5. 失败超过阈值后按 `failureAction` 触发 AI 诊断或停止。

### 7.5 Sandbox 恢复

sandbox 重建或 agent-dialog 重启后：

1. 读取 `.agent-state/run-profiles/index.json`。
2. 恢复 Web 可见的 profile 列表。
3. 对 `runMode=long_running` 的 profile 提示或自动恢复运行。
4. 重建 `runtime-state.json`。
5. 重新解析预览 URL。

第一版恢复策略建议保守：进入工作台后提示用户恢复长期运行服务，不默认静默启动所有服务。

## 8. 与 Skill Center 的关系

`workspace-preview` 是 Skill Center 中的官方 Skill。安装后进入：

```text
.skills/workspace-preview/
  SKILL.md
  agents/openai.yaml
  references/
    run-profile-schema.md
    framework-detection.md
```

`SKILL.md` 保持短，只定义：

1. 什么时候使用。
2. 必须读取哪些项目文件。
3. 必须输出 Run Profile。
4. 验证和修复必须在当前对话 session 中可见。
5. 所有修改必须进入 Git 可见变更。
6. Skill 正文、说明、默认提示词和引用文档必须使用中文；代码、命令、API 路径、配置键名、JSON 字段和专有名词可以保留英文。

细节放入 references：

| 文件 | 内容 |
|---|---|
| `run-profile-schema.md` | `index.json` 字段、示例和校验规则。 |
| `framework-detection.md` | Next、Vite、Spring Boot、FastAPI、Go、Docker Compose 等识别规则。 |

## 9. 模块边界

| 模块 | 职责 |
|---|---|
| `web` | 预览设置页、profile 表单、状态展示、触发当前 session 指令。 |
| `agent-dialog` | 读写 Run Profile、运行进程、采集日志、健康检查、文件变更监听、调用 provider 执行 AI 诊断。 |
| `control-plane` | sandbox 生命周期、OpenSandbox endpoint、runtime config 长期同步。 |
| `workspace-preview` Skill | 指导 AI 如何分析、生成、验证、监管和修复。 |

control-plane 不直接理解 `startCommand`、`env`、`healthCheck` 的执行细节。它最多通过 runtime config 保存恢复配置摘要。

## 10. 错误处理

| 场景 | 处理 |
|---|---|
| 未安装 `workspace-preview` Skill | 新标签页不展示 `预览` 工具入口；用户需先在技能中心安装 Skill。 |
| AI 无法识别项目 | 允许用户添加自定义 profile，并提示 AI 读取用户输入后再次验证。 |
| 依赖安装失败 | 当前对话 session 展示错误，AI 可按权限修复。 |
| 端口冲突 | 按 `portConflictPolicy` 自动改写、询问或失败。 |
| 健康检查失败 | 右侧显示最近错误，提供 `让 AI 诊断`。 |
| 长期运行反复失败 | 达到 `maxRestartAttempts` 后停止自动重启并提示用户。 |
| Secret 缺失 | 不写真实 secret，提示用户补充或使用集成服务。 |

## 11. 安全规则

1. 不在仓库写入真实 secret。
2. `.agent-state/` 和 `.skills/` 必须被 Git 忽略。
3. AI 修改代码或配置前必须在对话中说明原因。
4. AI 修改后必须汇总文件路径、修改目的和验证结果。
5. 高风险操作，例如 migration、删除数据、重置仓库、强制覆盖配置，必须询问用户。
6. Web 不直接执行命令。
7. 预览 iframe 使用现有 sandbox 策略，不扩大浏览器权限。

## 12. 实施顺序建议

1. 新增 `workspace-preview` Skill 包设计与制品。
2. agent-dialog 增加 Run Profile store，读写 `.agent-state/run-profiles/index.json`。
3. Web 增加预览设置页三栏 UI，先支持本地编辑 profile。
4. Web 增加触发当前对话 session 的 `workspace-preview` 指令入口。
5. agent-dialog 增加 profile 进程管理、日志缓存和健康检查。
6. 接入 OpenSandbox endpoint，展示外部预览 URL。
7. 增加长期运行和文件变更监管。
8. 补充 smoke 和协议文档。

## 13. 验收

第一版验收：

1. 未存在 Run Profile 时，预览页可触发 `workspace-preview` 生成配置。
2. 设置页左侧能展示多个 profile。
3. 用户可编辑运行环境、命令、环境变量、端口、健康检查和监管策略。
4. 点击保存并验证后，AI 在当前对话 session 中逐步展示验证过程。
5. 验证成功后，右侧展示预览 URL、容器端口、健康检查和最近验证时间。
6. 运行失败时，右侧展示错误摘要，并可触发 AI 诊断。
7. `.agent-state/run-profiles/index.json` 被正确写入。
8. AI 修改代码或配置后，版本控制页能看到对应变更。

长期运行验收：

1. 开启长期运行后，进程退出会按策略重启。
2. 文件变更后按策略提示或重新部署。
3. 连续失败达到阈值后停止自动重启并提示用户。
