# Agent Dialog Provider Catalog 设计

日期：2026-05-11  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-yepanywhere-capability-roadmap-design.md`
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`
- `docs/protocols/session-runtime.md`
- `docs/modules/agent-dialog/ARCHITECTURE.md`

---

## 1. 背景

当前 `agent-dialog` 已经能在 session snapshot 中返回 `availableModels`，并通过 CLIProxy gateway 配置给 Codex/Claude 注入上游模型。但 provider 层还没有一个稳定 catalog API，Web 无法在进入 session 前知道：

1. 哪些 provider 可用。
2. provider 是否已安装或认证。
3. provider 支持哪些模型。
4. provider 支持哪些运行期能力。
5. 不同 provider 的默认 runner mode 和默认模型是什么。

yepanywhere 在 `packages/server/src/sdk/providers/types.ts` 和 provider routes 中有类似能力。本项目不照搬完整账号和 CLI 检测体系，只实现容器内 runtime 需要的最小 provider catalog。

## 2. 目标

1. `agent-dialog` 提供 `GET /v1/providers`。
2. catalog 返回 `codex`、`claude`、`fake` 三类 provider 的状态、模型和能力。
3. 模型来源优先使用 CLIProxy gateway models，其次使用 provider 默认模型。
4. provider adapter 暴露最小 metadata，不把实现细节泄漏给 Web。
5. Web 可以基于 catalog 控制 provider 选择、模型切换、thinking、approval、interrupt 和 slash commands 入口。

## 3. 非目标

1. 不实现 provider 登录流程。
2. 不读取或返回真实 API key、token、auth 文件内容。
3. 不做 `gemini`、`opencode`、`claude-ollama` 等新 provider。
4. 不做 `gh`、`curl`、`web_search` 等工具级可用性探测。
5. 不改变 `POST /v1/sessions`、`POST /messages` 和 SSE 事件协议。

## 4. API 设计

### 4.1 `GET /v1/providers`

返回：

```json
{
  "providers": [
    {
      "id": "codex",
      "displayName": "Codex",
      "defaultRunnerMode": "codex_app_server",
      "installed": true,
      "authenticated": true,
      "enabled": true,
      "defaultModel": "gpt-5.5",
      "models": [
        {
          "id": "gpt-5.5",
          "label": "GPT-5.5",
          "provider": "codex",
          "runnerMode": "codex_app_server"
        }
      ],
      "capabilities": {
        "approval": true,
        "interrupt": true,
        "thinking": true,
        "dynamicModel": true,
        "slashCommands": false,
        "attachments": false
      },
      "statusMessage": null
    }
  ]
}
```

字段说明：

| 字段 | 含义 |
|---|---|
| `id` | provider 标识，第一版为 `codex`、`claude`、`fake` |
| `displayName` | Web 展示名 |
| `defaultRunnerMode` | control-plane 创建项目时可使用的默认 runner mode |
| `installed` | 当前容器内 provider runtime 是否具备启动条件 |
| `authenticated` | provider 是否具备调用上游的最小认证条件 |
| `enabled` | 当前配置是否允许用户选择该 provider |
| `defaultModel` | 新 session 默认模型 |
| `models` | provider 可选模型列表 |
| `capabilities` | Web 控件和运行期行为所需能力 |
| `statusMessage` | 不可用时的简短原因，不包含密钥值 |

### 4.2 错误策略

1. catalog API 本身不因单个 provider 检测失败返回 500。
2. 单个 provider 检测失败时，该 provider 返回 `enabled=false` 和 `statusMessage`。
3. 只有配置解析或服务内部异常才返回 500。

## 5. provider metadata 设计

新增 provider metadata 层，避免把检测逻辑散落在 route 中：

```ts
export interface ProviderCatalogItem {
  id: ProviderName;
  displayName: string;
  defaultRunnerMode: RunnerMode;
  installed: boolean;
  authenticated: boolean;
  enabled: boolean;
  defaultModel: string;
  models: ProviderModel[];
  capabilities: ProviderCapabilities;
  statusMessage?: string | null;
}

export interface ProviderCapabilities {
  approval: boolean;
  interrupt: boolean;
  thinking: boolean;
  dynamicModel: boolean;
  slashCommands: boolean;
  attachments: boolean;
}
```

第一版能力映射：

| Provider | approval | interrupt | thinking | dynamicModel | slashCommands | attachments |
|---|---:|---:|---:|---:|---:|---:|
| `codex` | true | true | true | true | false | false |
| `claude` | true | true | true | true | false | false |
| `fake` | true | true | false | false | false | false |

说明：

1. `attachments=false` 是当前事实；等 Upload / Attachments 专题落地后再打开。
2. `slashCommands=false` 是当前事实；后续如果 Claude SDK 动态命令接入，再改为 provider 真实值。
3. `thinking=true` 表示 provider 接受 thinking 开关或能映射到相近能力，不代表所有模型都实际启用推理模式。

## 6. 模型来源

模型列表按以下顺序生成：

1. `VIBE_WORK_LLM_GATEWAY_MODELS_JSON` 中匹配 provider/runnerMode 的模型。
2. provider 默认模型列表。
3. fallback 到 `default`。

`defaultModel` 选择规则：

1. 如果 session defaults 已配置 provider 默认模型，优先使用配置值。
2. 否则使用模型列表第一项。
3. 如果模型列表为空，使用 `default`。

## 7. 认证与安装状态

第一版采用粗粒度检测：

### Codex

`installed=true` 条件：

1. gateway 开启时，视为可通过 CLIProxy 调用。
2. gateway 关闭时，保守检查 Codex app-server 启动所需配置或可执行入口。

`authenticated=true` 条件：

1. gateway 开启时，`VIBE_WORK_LLM_GATEWAY_API_KEY` 存在。
2. gateway 关闭时，检查 provider 可用的最小 auth 环境，不读取密钥内容。

### Claude

`installed=true` 条件：

1. gateway 开启时，视为可通过 Claude-compatible upstream 调用。
2. gateway 关闭时，检查 Claude SDK 运行条件。

`authenticated=true` 条件：

1. gateway 开启时，`VIBE_WORK_ANTHROPIC_AUTH_TOKEN` 或 gateway API key 存在。
2. gateway 关闭时，检查 Claude SDK auth 环境或配置目录是否存在，不读取敏感内容。

### Fake

`installed=true`、`authenticated=true`、`enabled=true` 恒为 true。

## 8. Web 使用方式

Web 项目管理首页可以在创建项目前调用 `GET /v1/providers`：

1. provider 不可用时禁用选项并显示 `statusMessage`。
2. 创建项目时使用 `provider.id` 和 `defaultRunnerMode`。
3. 工作台内模型下拉优先使用 session snapshot 的 `availableModels`，没有 session 时使用 catalog。
4. capability 决定按钮显示：
   - `interrupt=false` 时隐藏 stop。
   - `thinking=false` 时禁用 thinking toggle。
   - `approval=false` 时不展示 approval 操作区。
   - `attachments=false` 时隐藏上传入口。

## 9. control-plane 边界

第一版建议 Web 直连 agent-dialog catalog，不让 control-plane 代理 provider catalog。原因：

1. provider 状态属于容器内 runtime 事实。
2. OpenSandbox 模式下，不同 sandbox 镜像可能有不同 provider 能力。
3. control-plane 只负责创建 session 和返回 endpoint，不应判断 provider runtime 细节。

如果后续需要在项目创建前选择 provider，而此时还没有 sandbox，可由 control-plane 返回静态 provider 列表；进入工作台后再以 agent-dialog catalog 为准。

## 10. 验收标准

1. fake 模式下 `GET /v1/providers` 返回 `codex`、`claude`、`fake`。
2. gateway models 配置存在时，`codex.models` 包含 gateway 模型。
3. provider 不可用时 API 仍返回 200，并在对应 provider 上标记 `enabled=false`。
4. Web 能根据 `capabilities` 控制模型、thinking、approval、interrupt 和附件入口。
5. provider catalog 不返回任何 API key、token 或 auth 文件内容。

