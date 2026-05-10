# Session Runtime 协议

## 作用

Session runtime 协议描述 Web 打开项目工作台时，`control-plane`、sandbox 内 `agent-dialog` 和 Web 如何协作创建或恢复唯一运行期 session。

## 当前事实来源

- Control-plane Web DTO：`apps/web/src/lib/api/control-plane-client.ts`
- Agent-dialog client：`apps/web/src/lib/api/agent-dialog-client.ts`
- Agent-dialog session routes：`apps/agent-dialog/src/routes/session-routes.ts`
- Control-plane session controller：`apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`

## 主链路

```text
Web ProjectWorkspacePage
  -> control-plane POST /projects/{projectId}/session
    -> ensure sandbox
    -> agent-dialog POST /v1/sessions
  -> Web receives ProjectSessionView
  -> Web directly calls agent-dialog browser API
```

## `ProjectSessionView` 关键字段

| 字段 | 用途 |
|---|---|
| `project` | 项目 id、name、provider、runnerMode、status |
| `session` | control-plane agent session 与 agent-dialog session 信息 |
| `sandbox` | sandbox id、status、workspacePath、agentDialogPublicBaseUrl |
| `runtimeDefaults` | 默认 model、permissionMode、thinkingEnabled |
| `capabilities` | interrupt、approval、reasoning、attachments、slash tools 能力 |
| `runtimeAccess` | 浏览器访问 runtime 的认证模式和可选 token |
| `browserLease` | 当前浏览器 client id 和是否接管旧连接 |

## Web 访问边界

- 项目列表、项目创建、session 创建/恢复、preview descriptor 走 `control-plane`。
- 消息、SSE、workspace 文件、transcript、approval、中断、权限模式切换走 `agent-dialog`。
- `control-plane` 不代理 Web 运行期消息和 SSE。

## 修改规则

1. 改 `ProjectSessionView` 字段时，同步 Java DTO、Web `control-plane-client.ts`、页面/hook 和测试。
2. 改 `agent-dialog` browser API 路径时，同步 `agent-dialog-client.ts`、route 测试和本文档。
3. 改认证模式时，同步 `runtimeAccess`、fetch header、SSE query 参数和安全文档。
4. OpenSandbox 生命周期仍只能通过官方 JVM SDK 管理。
