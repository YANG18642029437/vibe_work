# Runtime 边界与部署简化设计

日期：2026-05-14  
状态：设计草案，待用户审阅  
关联模块：`apps/control-plane`、`apps/agent-dialog`、`apps/web`、`docs/runbooks`

---

## 1. 背景

当前 `vibe_work` 已经形成 Java control-plane、OpenSandbox sandbox、容器内 agent-dialog 和 React Web 工作台的最小闭环，但运行和部署体验开始变重：

1. Web 工作台进入项目后仍直接调用部分 control-plane 运行期接口，control-plane 与 agent-dialog 的职责边界不够硬。
2. control-plane 仍持久化 `AgentSession`，但 session、browser takeover、transcript、metadata、process queue 等事实已经更适合由 agent-dialog 管理。
3. Git remote / credential 使用专用项目字段和 `vw_git_credentials` 表，难以扩展到 npm、pip、SSH、云服务凭证等后续 sandbox 恢复配置。
4. agent-dialog 未来可能独立部署，因此需要明确创建入参、回调协议和回调失败策略。
5. 根 `.env` 混合了 control-plane、agent-dialog、Web、镜像仓库和 LLM 网关配置，启动和排查成本高。
6. fake 本地调试与 server01 K8s/OpenSandbox 准生产部署缺少两套清晰手册。

本设计聚焦第一阶段改造，不拆分 Web 项目，也不把工作台 Web 打包进 sandbox。

## 2. 目标

1. control-plane 退出 agent session 管理，只管理项目、sandbox 生命周期、preview 和 sandbox restore config。
2. 进入工作台时使用 runtime 启动语义，替代 session 管理语义。
3. 工作台运行期能力收敛到 agent-dialog，preview 保留 control-plane 例外。
4. 使用统一 `vw_sandbox_runtime_configs` 表保存项目级 sandbox 恢复配置。
5. agent-dialog 在 `.agent-state/runtime-configs` 保存当前 sandbox 本地配置，secret 使用 sandbox-local 加密。
6. 设计 agent-dialog 到 control-plane 的统一批量事件回调接口，失败不阻断本地使用。
7. 第一版不做自动重试，只支持用户手动同步失败配置。
8. 将 `.env` 拆成 `.env.control-plane`、`.env.agent-dialog`、`.env.web`。
9. 将 LLM provider 兼容环境变量派生逻辑从 control-plane 下沉到 agent-dialog。
10. 新增 fake 本地调试和 server01 K8s/OpenSandbox 准生产部署 runbook。

## 3. 非目标

1. 第一阶段不拆 `apps/web`，不新增 `apps/workbench-web`。
2. 第一阶段不把工作台 Web 静态资源放进 agent-dialog 镜像或 sandbox。
3. 第一阶段不将 preview 聚合到 agent-dialog。
4. 第一阶段不实现生产级 secret vault。
5. 第一阶段不做 runtime config 自动重试、后台 outbox drain 或高频同步轮询。
6. 第一阶段不做完整 Git 客户端，commit、push、pull、branch、merge 等仍由用户发起 AI 任务或 terminal 完成。

## 4. 模块边界

新的职责边界：

```text
control-plane = 项目 + sandbox 生命周期 + preview + restore config
agent-dialog  = session + workspace runtime + agent process
web           = 项目管理 UI + 工作台 UI
```

control-plane 保留：

1. 项目列表、项目创建和项目基础信息。
2. OpenSandbox sandbox 创建、查询、续期、删除。
3. sandbox endpoint 和 preview descriptor 查询。
4. 项目到 sandbox workspace/PVC 的绑定事实源。
5. `vw_sandbox_runtime_configs` 长期恢复配置。
6. 创建或恢复 sandbox 时向 agent-dialog 下发 runtime bootstrap 信息。

agent-dialog 负责：

1. `agentDialogSessionId`、`externalSessionId`、browser takeover。
2. transcript、session metadata、process queue、permission mode、model。
3. 消息、SSE、approval、interrupt。
4. workspace 文件、terminal、Git status/diff/log。
5. runtime config 本地保存、sandbox-local secret 加密、本地生效。
6. 统一批量事件回调 control-plane。
7. 从统一 LLM gateway 配置派生 Codex / Claude provider 兼容环境变量。

Web 工作台保留两个 control-plane 调用：

```text
POST /projects/{projectId}/runtime
GET  /projects/{projectId}/preview
```

`POST /projects/{projectId}/runtime` 是进入工作台前确保 sandbox runtime 可用的启动接口。它替代原 `POST /projects/{projectId}/session` 的新语义，但不再表示 control-plane 管理 agent session。

`GET /projects/{projectId}/preview` 保留在 control-plane，因为 preview descriptor 依赖 OpenSandbox endpoint 解析和 sandbox binding。让 agent-dialog 代理 preview 会增加内部调用和错误传播，第一阶段收益不大。

其他工作台运行期能力走 agent-dialog。

## 5. Runtime 启动接口

新增推荐接口：

```text
POST /projects/{projectId}/runtime
```

职责：

1. 确保项目存在。
2. 确保 sandbox 存在；不存在或失效时创建/重建。
3. 确认 agent-dialog endpoint 可用。
4. 将统一 LLM gateway 配置、callback 配置和 restore configs 注入 sandbox / agent-dialog。
5. 返回 Web 访问 agent-dialog 所需的 runtime 入口。

响应建议命名为 `ProjectRuntimeView` 或 `WorkbenchRuntimeView`：

```json
{
  "project": {
    "projectId": "project_xxx",
    "name": "Todo App",
    "provider": "codex",
    "runnerMode": "codex_app_server",
    "status": "active"
  },
  "sandbox": {
    "opensandboxId": "sbox_xxx",
    "sandboxStatus": "ready",
    "workspacePath": "/workspace/projects/ws_xxx",
    "persistentStorageKind": "pvc",
    "persistentStorageKey": "vibe-work-project-xxx",
    "agentDialogPublicBaseUrl": "https://runtime.example.local/adlg/project_xxx",
    "expiresAt": "2026-05-14T12:00:00Z"
  },
  "runtimeAccess": {
    "authMode": "none"
  },
  "restoreConfigSync": {
    "status": "synced",
    "failedCount": 0
  }
}
```

兼容策略：

1. `POST /projects/{projectId}/session` 短期保留为 alias。
2. 新文档、新 Web hook 和新测试使用 `/runtime`。
3. `vw_agent_sessions` 标记为废弃，不再作为新链路事实源。

## 6. 数据模型

### 6.1 保留与废弃

保留：

```text
vw_projects
vw_sandbox_bindings
```

废弃：

```text
vw_agent_sessions
vw_git_credentials
vw_projects.git_remote_url
vw_projects.git_remote_name
vw_projects.git_credential_ref
vw_projects.git_credential_type
vw_projects.git_remote_configured_at
```

废弃字段和表不要求第一阶段物理删除，可以先停止新链路写入，并通过 migration / 文档标记过渡。

### 6.2 新表：vw_sandbox_runtime_configs

新增统一表：

```text
vw_sandbox_runtime_configs
```

它是项目级 sandbox restore config 的长期事实源，用于 sandbox 重建时恢复 agent-dialog / workspace runtime 能力。

建议字段：

| 字段 | 含义 |
|---|---|
| `config_id` | 主键 |
| `project_id` | 所属项目 |
| `config_type` | 配置类型，例如 `git.remote`、`git.credential`、`env.var` |
| `config_data` | 配置正文 JSON，包含 `configKey`、非敏感配置、脱敏提示等展示与恢复元数据 |
| `secret_ciphertext` | 可选，加密后的 secret |
| `secret_nonce` | 可选，secret 解密 nonce |
| `key_id` | 可选，加密主密钥 id |
| `restore_policy` | `sandbox_local`、`inject_on_sandbox_create`、`disabled` |
| `source` | `agent_dialog`、`web`、`control_plane` |
| `status` | `active`、`disabled`、`deleted` |
| `created_at` | 创建时间 |
| `updated_at` | 更新时间 |

唯一约束通过 JSON 表达式索引表达：

```text
(project_id, config_type, config_data->>'configKey')
```

`configKey` 必须存在于 `config_data`，用于区分同类型配置，例如 `origin`、`NPM_TOKEN`。

实体命名规则：

1. control-plane 持久化实体使用 Java camelCase，但字段语义必须和数据库列保持一致。
2. 新实体建议命名为 `SandboxRuntimeConfig`，字段使用 `configId`、`projectId`、`configType`、`configData`、`secretCiphertext`、`secretNonce`、`keyId`、`restorePolicy`、`source`、`status`、`createdAt`、`updatedAt`。
3. 数据库列使用对应 snake_case：`config_id`、`project_id`、`config_type`、`config_data`、`secret_ciphertext`、`secret_nonce`、`key_id`、`restore_policy`、`source`、`status`、`created_at`、`updated_at`。
4. 禁止出现语义漂移命名，例如实体字段 `configData` 对应数据库列 `config_data`，不要额外追加用途后缀。

示例：Git remote

```json
{
  "configType": "git.remote",
  "configData": {
    "configKey": "origin",
    "remoteName": "origin",
    "remoteUrl": "https://github.com/example/repo.git",
    "credentialConfigKey": "origin"
  },
  "restorePolicy": "sandbox_local"
}
```

示例：Git credential

```json
{
  "configType": "git.credential",
  "configData": {
    "configKey": "origin",
    "credentialType": "pat",
    "usernameHint": "y***g",
    "secretHint": "****abcd"
  },
  "restorePolicy": "sandbox_local"
}
```

## 7. agent-dialog 本地状态

agent-dialog 使用 `.agent-state/runtime-configs` 记录当前 sandbox 可用配置和同步状态：

```text
.agent-state/
  runtime-configs/
    index.json
    safe/
      git.remote.origin.json
    secrets/
      git.credential.origin.secret.json
    keys/
      runtime-config.local.key
```

`safe/` 保存非敏感配置。`secrets/` 保存 sandbox-local 加密 secret。`keys/runtime-config.local.key` 是当前 sandbox/PVC 的本地加密 key。

secret 文件示例：

```json
{
  "schemaVersion": 1,
  "configType": "git.credential",
  "configKey": "origin",
  "secretEncoding": "sandbox-local-v1",
  "secretCiphertext": "base64-ciphertext",
  "secretNonce": "base64-nonce",
  "secretHint": "****abcd",
  "restorePolicy": "sandbox_local",
  "sync": {
    "status": "synced",
    "lastSyncedAt": "2026-05-14T10:00:00.000Z"
  },
  "updatedAt": "2026-05-14T10:00:00.000Z"
}
```

安全边界：

1. `sandbox-local-v1` 不是生产级 secret vault。
2. 它适用于本地实验和可信 sandbox 环境。
3. 如果持久卷整体泄露，key 与 ciphertext 同在卷中，不能抵御卷级泄露。
4. `.agent-state/` 必须继续被 `.gitignore` 忽略。
5. 后续生产多租户应升级为 control-plane、Kubernetes Secret 或外部 Vault 注入。

## 8. 统一批量事件回调

control-plane 提供统一内部接口：

```text
POST /internal/agent-dialog/events
```

请求：

```json
{
  "schemaVersion": 1,
  "source": {
    "projectId": "project_xxx",
    "sandboxId": "sbox_xxx",
    "agentDialogInstanceId": "adlg_runtime_xxx"
  },
  "events": [
    {
      "eventId": "evt_xxx",
      "eventType": "runtime_config_changed",
      "occurredAt": "2026-05-14T10:00:00.000Z",
      "payload": {
        "configType": "git.remote",
        "configData": {
          "configKey": "origin",
          "remoteName": "origin",
          "remoteUrl": "https://github.com/example/repo.git",
          "credentialConfigKey": "origin"
        },
        "restorePolicy": "sandbox_local"
      }
    }
  ]
}
```

第一批事件类型：

```text
runtime_config_changed
runtime_config_deleted
runtime_config_sync_requested
```

响应：

```json
{
  "accepted": true,
  "results": [
    {
      "eventId": "evt_xxx",
      "status": "stored"
    }
  ]
}
```

部分失败：

```json
{
  "accepted": false,
  "results": [
    {
      "eventId": "evt_a",
      "status": "stored"
    },
    {
      "eventId": "evt_b",
      "status": "rejected",
      "message": "INVALID_CONFIG_TYPE"
    }
  ]
}
```

鉴权：

1. control-plane 创建/启动 runtime 时向 agent-dialog 提供 callback URL 和 callback token。
2. agent-dialog 回调时携带 `Authorization: Bearer <callbackToken>`。
3. control-plane 只在 internal endpoint 接受该 token。
4. callback 配置缺失时，agent-dialog 标记 callback disabled，但本地 runtime config 仍可用。

失败策略：

1. 回调失败不阻断 agent-dialog 本地使用。
2. 第一版不自动重试。
3. 第一版不做后台 outbox drain。
4. 回调失败只记录 `syncStatus=failed` 和 `lastSyncError`。
5. 用户手动点击同步时再次投递。

agent-dialog 浏览器 API：

```text
GET  /v1/sessions/{sessionId}/runtime-configs
POST /v1/sessions/{sessionId}/runtime-configs/{configId}/sync
POST /v1/sessions/{sessionId}/runtime-configs/sync
```

## 9. LLM 网关注入边界

control-plane 只注入统一 LLM gateway 配置：

```text
VIBE_WORK_LLM_GATEWAY_ENABLED
VIBE_WORK_LLM_GATEWAY_BASE_URL
VIBE_WORK_LLM_GATEWAY_API_KEY
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS
VIBE_WORK_LLM_GATEWAY_MODELS_JSON
```

control-plane 不再注入 provider 私有兼容变量：

```text
OPENAI_BASE_URL
OPENAI_API_KEY
VIBE_WORK_ANTHROPIC_BASE_URL
VIBE_WORK_ANTHROPIC_AUTH_TOKEN
VIBE_WORK_ANTHROPIC_DEFAULT_MODEL
```

agent-dialog 读取统一 gateway 配置后，为 provider adapter 派生兼容环境变量：

```text
统一 gateway 配置
  -> agent-dialog config
    -> Codex provider env
    -> Claude provider env
```

`OPENAI_*` 和 `VIBE_WORK_ANTHROPIC_*` 可以作为 legacy fallback 保留，但不作为准生产部署必填配置。

## 10. env 拆分

根 `.env` 拆成三份：

```text
.env.control-plane
.env.agent-dialog
.env.web
```

### 10.1 .env.control-plane

只放 control-plane 运行配置：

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

`VIBE_WORK_JAVA_HOME` 不进入 env，继续记录在 `AGENTS.md` / README 开发说明中。

`VIBE_WORK_FAKE_SANDBOX` 是旧兼容开关，不写入新 env。

`VIBE_WORK_FAKE_PREVIEW_PORT=0` 表示 fake 模式下不自动配置默认 preview 端口。

### 10.2 .env.agent-dialog

只放本地直接运行 agent-dialog 和镜像发布配置：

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
```

本地调试 Claude provider 的可选项：

```env
VIBE_WORK_CLAUDE_SOURCE_CONFIG_DIR=/Users/yangyongxiang/.claude
```

不放：

```text
VIBE_WORK_LLM_GATEWAY_*
CONTROL_PLANE_CALLBACK_*
OPENAI_*
VIBE_WORK_ANTHROPIC_*
```

### 10.3 .env.web

只放 Web dev server 和浏览器访问入口：

```env
WEB_HOST=127.0.0.1
WEB_PORT=5173
VITE_CONTROL_PLANE_BASE_URL=http://127.0.0.1:8080
VITE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
```

可选本地调试项：

```env
VITE_AGENT_WORKSPACE_ROOT=/tmp/vibe-work-web-projects
```

### 10.4 脚本

新增/调整：

```text
scripts/with-env.sh control-plane <command>
scripts/with-env.sh agent-dialog <command>
scripts/with-env.sh web <command>

scripts/dev/start-control-plane.sh
scripts/dev/start-agent-dialog.sh
scripts/dev/start-web.sh
```

加载规则：

```text
control-plane -> .env.control-plane
agent-dialog  -> .env.agent-dialog
web           -> .env.web
```

短期可以 fallback 到根 `.env`，但新文档和新命令都使用三份 env。

## 11. Runbook

新增：

```text
docs/runbooks/fake-local-dev.md
docs/runbooks/sandbox-preprod-deploy.md
```

### 11.1 fake-local-dev

用于本机开发，不依赖 OpenSandbox/K8s。

启动顺序：

```bash
./scripts/dev/start-agent-dialog.sh
./scripts/dev/start-control-plane.sh
./scripts/dev/start-web.sh
```

验收点：

1. Web 可以创建项目。
2. 打开项目时 control-plane 返回 runtime 信息。
3. Web 工作台连接 agent-dialog SSE。
4. fake provider 返回消息。
5. 文件、Git status、terminal 基础能力可用。
6. runtime config 写入 `.agent-state/runtime-configs`。
7. 回调失败时显示未同步，但当前 sandbox 继续可用。

### 11.2 sandbox-preprod-deploy

用于 `server01` 的 K8s/OpenSandbox 环境，运行形态接近生产。

镜像地址：

```text
crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
```

构建推送：

```bash
export AGENT_DIALOG_IMAGE="$ACR_REGISTRY/$ACR_NAMESPACE/$AGENT_DIALOG_IMAGE_REPOSITORY:preprod"

printf '%s' "$ACR_PASSWORD" | docker login \
  --username="$ACR_USERNAME" \
  --password-stdin \
  "$ACR_REGISTRY"

docker build -t "$AGENT_DIALOG_IMAGE" -f deploy/opensandbox/agent-dialog.Dockerfile .
docker push "$AGENT_DIALOG_IMAGE"
```

K8s imagePullSecret：

```bash
kubectl create secret docker-registry aliyun-acr-pull \
  --docker-server="$ACR_REGISTRY" \
  --docker-username="$ACR_USERNAME" \
  --docker-password="$ACR_PASSWORD"
```

准生产 control-plane 使用：

```env
VIBE_WORK_SANDBOX_MODE=openSandbox
AGENT_DIALOG_IMAGE=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
```

验收点：

1. control-plane 可以通过 OpenSandbox 创建 sandbox。
2. sandbox 使用 ACR agent-dialog 镜像启动。
3. agent-dialog healthz 可访问。
4. Web 打开项目后拿到 agentDialogPublicBaseUrl。
5. Web 工作台消息/SSE 可用。
6. runtime config 写入 `.agent-state/runtime-configs`。
7. 手动同步可写入 `vw_sandbox_runtime_configs`。
8. preview 仍由 control-plane 查询 OpenSandbox endpoint。

## 12. 测试与验收

实现阶段建议覆盖：

1. control-plane `/runtime` controller/service 测试。
2. `vw_sandbox_runtime_configs` migration 与 mapper/service 测试。
3. `/internal/agent-dialog/events` 批量存储、部分失败、鉴权测试。
4. agent-dialog runtime config 文件读写、sandbox-local 加密/解密测试。
5. agent-dialog 手动 sync API 测试。
6. LLM gateway provider env 派生测试。
7. Web hook 从 `/session` 切到 `/runtime` 的组件测试。
8. fake-local-dev runbook smoke。
9. sandbox-preprod-deploy runbook smoke。

## 13. 风险与后续

1. `sandbox-local-v1` 不能抵御卷级泄露，后续生产多租户需要外部 vault。
2. `/session` 到 `/runtime` 的兼容过渡需要避免 Web 和 Java DTO 大面积同时破坏。
3. `vw_agent_sessions` 停用后，历史数据查询和旧 smoke 脚本需要同步更新。
4. runtime config 类型需要保持白名单，避免任意 JSON 成为不可控注入面。
5. server01 准生产环境需要确认 ACR imagePullSecret 如何挂到 OpenSandbox 创建的 sandbox pod。
