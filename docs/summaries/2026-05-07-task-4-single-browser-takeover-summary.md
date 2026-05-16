# Task 4 单项目单浏览器接管阶段总结

## 完成内容

- 加强 `agent-dialog` session 订阅接管测试：
  - browser A 订阅同一个 session。
  - browser B 订阅同一个 session。
  - browser A 收到 `browser_takeover` 并关闭连接。
  - browser B 保持 `connected`。
- 补齐 Web `browser_takeover` reducer 状态：
  - `connectionState=closed`。
  - `processState=terminated`。
  - `composerDisabled=true`。
  - `takeoverMessage=该项目已在另一个浏览器中打开`。
  - 追加一条 system message，方便对话流里看到接管原因。
- 修复 Web SSE 状态稳定性：
  - EventSource 命名事件使用 `addEventListener` 监听。
  - 原生 EventSource `error` 事件不再被当成业务 `error` JSON 解析。
  - 已进入 `closed` 的 takeover 状态不会再被后续原生关闭事件覆盖成 `reconnecting`。
- 修复 `agent-dialog` SSE CORS：
  - `writeSseHeaders` 显式返回 `access-control-allow-origin: *`。
  - 解决 Web `http://127.0.0.1:5173` 直连 agent-dialog `http://127.0.0.1:8787` 的浏览器跨域拦截。

## 验证命令

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
pnpm --dir apps/agent-dialog test
pnpm --dir apps/agent-dialog typecheck
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

## 本地联调观察

- SSE 响应已包含：

```http
content-type: text/event-stream; charset=utf-8
access-control-allow-origin: *
```

- 浏览器可以从 Web origin 直连 agent-dialog SSE。
- 同一项目多个浏览器连接时，新浏览器会接管旧浏览器；旧浏览器应显示“该项目已在另一个浏览器中打开”。

## 当前边界

- `control-plane` 和 `agent-dialog` 仍使用内存态。重启任意一个服务后，旧项目或旧 `agentDialogSessionId` 可能失效。
- 如果重启了 `agent-dialog`，需要重新创建项目或重启 `control-plane` 让两边内存态重新对齐。
- 后续需要补 `agent-dialog SESSION_NOT_FOUND` 后由 control-plane 重新创建项目级 session 的恢复逻辑。
