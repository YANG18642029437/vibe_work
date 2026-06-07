# Agent-dialog Provider Catalog

`GET /v1/providers` 是 Web 判断 provider 可用性和能力的事实来源。

```json
{ "providers": [{ "id": "codex", "enabled": true, "models": [], "capabilities": {} }] }
```

- control-plane 不代理 provider catalog；Web 直连 sandbox 内 agent-dialog。
- 响应只暴露 provider 状态、模型 id/label、runner mode 和 capabilities。
- 禁止暴露 API key、token、认证文件路径、gateway secret。
- gateway 配置模型优先；没有配置时使用 provider 默认模型列表。
- `defaultModel` 使用模型列表第一项，缺省为 `default`。
- Web 控件必须以 capabilities 控制：approval、interrupt、thinking、dynamicModel、slashCommands、attachments。
