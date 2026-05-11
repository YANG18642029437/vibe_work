# Provider Capability Protocol

## 作用

`Provider Capability` 描述 `agent-dialog` 当前可用 provider 的安装状态、认证状态、模型目录和运行期能力。Web 用它控制模型选择、thinking、interrupt、approval、附件入口和 provider 创建选项。

## Endpoint

`GET /v1/providers`

该接口由 sandbox 内 `agent-dialog` 直接提供，`control-plane` 不代理。

## Response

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

## 字段语义

| Field | Meaning |
|---|---|
| `id` | provider 标识，当前包含 `codex`、`claude`、`fake`。 |
| `defaultRunnerMode` | provider 默认 runner mode，例如 `codex_app_server`、`claude_sdk`、`fake`。 |
| `installed` | 当前 runtime 是否具备该 provider 的基础实现。 |
| `authenticated` | 当前配置是否满足 provider 鉴权要求。 |
| `enabled` | Web 是否应该允许选择或使用该 provider。 |
| `models` | provider 当前可选模型。启用 LLM gateway 时来自 `VIBE_WORK_LLM_GATEWAY_MODELS_JSON`。 |
| `capabilities` | Web 控件和运行期行为开关。 |
| `statusMessage` | provider 不可用时给 UI 和排查使用的简短原因。 |

## 安全边界

- 响应禁止包含 API key、token、auth 文件路径中的敏感内容。
- `authenticated` 只能表达布尔状态，不能暴露具体凭证来源和值。
- gateway 模型目录可以暴露模型 id、label、provider、runner mode；不能把 gateway base URL、API key 或 Anthropic token 放入响应。

## 当前消费者

- `apps/web/src/hooks/use-agent-provider-catalog.ts`
- `apps/web/src/pages/project-workspace-page.tsx`
- `apps/web/src/pages/project-management-page.tsx`
- `apps/web/src/components/chat/agent-dialog-panel.tsx`
