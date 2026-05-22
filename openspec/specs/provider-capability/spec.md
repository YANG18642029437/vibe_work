# Provider 能力规格

## Purpose

描述 `GET /v1/providers` 的 provider 状态、模型目录、能力开关和安全边界。

## 当前事实来源

- Provider catalog builder：`apps/agent-dialog/src/providers/provider-catalog.ts`
- Provider route：`apps/agent-dialog/src/routes/provider-routes.ts`
- Web catalog client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Web catalog hook：`apps/web/src/hooks/use-agent-provider-catalog.ts`
- 项目创建消费方：`apps/web/src/pages/project-management-page.tsx`
- 工作台消费方：`apps/web/src/pages/project-workspace-page.tsx`
- Chat 控件消费方：`apps/web/src/components/chat/agent-dialog-panel.tsx`

## Requirements

### Requirement: Web 直连读取 provider 目录
系统 MUST 让 Web 通过 sandbox `agent-dialog` 直接读取 provider 目录。

#### Scenario: Web 展示 provider 选项
- **WHEN** Web 已知 `agentDialogBaseUrl`
- **THEN** Web MUST 调用 `GET /v1/providers`
- **AND** `agent-dialog` MUST 直接响应
- **AND** `control-plane` MUST NOT 代理 provider catalog

### Requirement: provider 目录暴露稳定状态
系统 MUST 为每个 provider 返回安装状态、认证状态、启用状态、默认模型、模型目录、能力开关和不可用原因。

#### Scenario: provider 可用
- **WHEN** provider 已安装且认证要求已满足
- **THEN** `installed`、`authenticated` 和 `enabled` MUST 为 `true`
- **AND** `statusMessage` MUST 为 `null`

#### Scenario: provider 不可用
- **WHEN** provider 认证或 gateway 配置无效
- **THEN** `enabled` MUST 为 `false`
- **AND** `statusMessage` MUST 包含简短且非敏感的排查原因

### Requirement: gateway 模型按 provider 和 runner mode 过滤
系统 MUST 在启用 LLM gateway 时，按 provider 和 runner mode 过滤结构化模型目录。

#### Scenario: gateway 配置多个 provider 模型
- **WHEN** gateway 模型配置包含多个 provider 的模型
- **THEN** `codex` catalog MUST 只包含匹配 `provider=codex` 和 `runnerMode=codex_app_server` 的模型
- **AND** `claude` catalog MUST 只包含匹配 `provider=claude` 和 `runnerMode=claude_sdk` 的模型

### Requirement: provider 目录不泄露密钥
系统 MUST 确保 provider 目录响应不包含 API key、token、认证文件路径中的敏感内容或 gateway secret。

#### Scenario: gateway 使用密钥
- **WHEN** gateway 配置包含 `apiKey` 或 `anthropicAuthToken`
- **THEN** `GET /v1/providers` 响应 MUST NOT 包含密钥原文
- **AND** `authenticated` MUST 只暴露布尔状态

### Requirement: Web 控件使用 provider 能力
系统 MUST 让 Web 根据 provider catalog 的 `capabilities` 控制运行期功能入口。

#### Scenario: Chat 面板渲染工具入口
- **WHEN** Web 已加载当前 session provider 的 `capabilities`
- **THEN** approval、attachments、dynamic model、interrupt、thinking 和 slash command 控件 MUST 优先使用 provider 能力值
- **AND** provider 目录未加载时 Web MAY 回退到 session view 的兼容能力字段

## 接口

### `GET /v1/providers`

该接口由 sandbox 内 `agent-dialog` 直接提供。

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
        "attachments": true
      },
      "statusMessage": null
    }
  ]
}
```

## Provider 清单

| Provider | displayName | defaultRunnerMode |
|---|---|---|
| `codex` | `Codex` | `codex_app_server` |
| `claude` | `Claude` | `claude_sdk` |
| `fake` | `Fake` | `fake` |

## 字段语义

| 字段 | 含义 |
|---|---|
| `id` | provider 标识，当前包含 `codex`、`claude`、`fake`。 |
| `displayName` | Web 展示名称。 |
| `defaultRunnerMode` | provider 默认 runner mode。 |
| `installed` | 当前 runtime 是否具备该 provider 的基础实现。 |
| `authenticated` | 当前配置是否满足 provider 鉴权要求。 |
| `enabled` | Web 是否应该允许选择或使用该 provider。 |
| `defaultModel` | 当前 provider 的默认模型，优先取过滤后的第一个模型。 |
| `models` | provider 当前可选模型；启用 gateway 时来自结构化 gateway models。 |
| `capabilities` | Web 控件和运行期行为能力开关。 |
| `statusMessage` | provider 不可用时给 UI 和排查使用的简短非敏感原因。 |

## 能力矩阵

| Provider | approval | interrupt | thinking | dynamicModel | slashCommands | attachments |
|---|---:|---:|---:|---:|---:|---:|
| `codex` | true | true | true | true | false | true |
| `claude` | true | true | true | true | false | true |
| `fake` | true | true | false | false | false | true |

## 修改规则

1. 修改 provider 目录字段时，必须同步 `provider-catalog.ts`、Web `ProviderCatalogItem` 类型和本 spec。
2. 新增 provider 时，必须更新 provider registry、provider catalog、Web provider 选项和 provider catalog 测试。
3. 修改能力语义时，必须同步 Web 控件可用性逻辑和 provider contract tests。
4. 修改 gateway 模型过滤或去重规则时，必须同步 `provider-catalog.test.ts`。
5. 修改鉴权状态投影时，必须确认响应不泄露 token、API key 或私有路径。

## 相关测试

- `apps/agent-dialog/tests/provider-catalog.test.ts`
- `apps/agent-dialog/tests/provider-routes.test.ts`
- `apps/agent-dialog/tests/session-routes.test.ts`
- `apps/web/src/pages/project-management-page.test.tsx`
- `apps/web/src/components/chat/agent-dialog-panel.test.tsx`
