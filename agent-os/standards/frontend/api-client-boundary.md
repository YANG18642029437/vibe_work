# Web API Client Boundary

Web 只能通过 client 模块访问后端，不在组件里散落裸 `fetch`。

```text
control-plane-client.ts  -> /api / control-plane
agent-dialog-client.ts   -> sandbox agent-dialog public base url
```

- 项目列表、项目创建、项目删除、runtime 创建/恢复、preview descriptor 走 `control-plane-client.ts`。
- 消息、SSE、workspace 文件、git、terminal、approval、模型/权限模式、runtime config 走 `agent-dialog-client.ts`。
- `control-plane-client.ts` 必须识别 `ResultData`，`code === 0` 返回 `data`，失败转 `AppError`。
- `agent-dialog-client.ts` 不包 `ResultData`；错误从 `{ error: { message } }` 或 HTTP 状态转为中文错误文案。
- `accessToken` 必须通过 `authInit/jsonAuthInit` 进入 header；SSE 只能按当前实现放入 query 参数。
- 新增 API 路径时，同步对应 TypeScript interface，不让页面组件推断响应结构。
