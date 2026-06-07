# Workspace Session Flow

打开工作台的主链路是 `control-plane runtime` + `agent-dialog session` 两段式。

```text
ProjectWorkspacePage
  -> POST /projects/{projectId}/runtime
  -> POST {agentDialogBaseUrl}/v1/sessions
  -> Web direct calls agent-dialog browser API
```

- `POST /projects/{projectId}/runtime` 只负责确保 sandbox runtime 和返回 `agentDialogPublicBaseUrl`。
- Web 使用 runtime 返回的 `workspacePath` 生成 `stateRoot = <workspacePath>/.agent-state`。
- `browserClientId` 来自浏览器本地稳定 ID，并参与 runtime/session query key。
- agent-dialog 启动期间允许对 502/503/connection refused 做短重试；control-plane runtime 创建失败不自动重试。
- 工作台状态刷新分组：文件/changes 一起刷新，preview/run profiles 一起刷新。
- `POST /projects/{projectId}/session` 是兼容接口，不作为新工作台主链路。
