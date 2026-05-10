# Permission Mode Smoke

## 作用

本文件用于手工验收 yepanywhere 权限模式对齐闭环，覆盖四种 mode、SSE 同步、审批联动和 Claude/Codex 双 provider 路径。

## 前置服务

终端 A（agent-dialog）：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

终端 B（control-plane）：

```bash
VIBE_WORK_FAKE_SANDBOX=true \
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

终端 C（web）：

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

浏览器打开：

```text
http://127.0.0.1:5173
```

## 验收步骤

### 1) 创建项目并进入工作台

1. 新建 `codex` 项目并进入工作台。
2. 顶部状态应显示已连接（`connected`）。
3. 对话底部模式控件默认显示 `Edit automatically`（`acceptEdits`）。

### 2) 运行中切换 mode（Web -> agent-dialog 直连）

1. 发送一条消息让 session 进入 `running`。
2. 在输入框下方模式下拉依次切换：
   - `Ask before edits`（`default`）
   - `Plan mode`（`plan`）
   - `Bypass permissions`（`bypassPermissions`）
3. 预期：
   - 不需要经过 control-plane 即可切换成功；
   - UI 模式立即变化；
   - 事件流中可看到 `mode-change`（由 agent-dialog 发出）。

### 3) 刷新页面后的 mode 恢复

1. 保持当前 mode 非默认值（例如 `plan`）。
2. 刷新浏览器。
3. 预期：
   - 页面重连后模式仍是刷新前值；
   - 输入区和状态栏一致；
   - 不需要再次手动设置 mode。

### 4) 审批联动：批准并切到自动编辑

1. 在 `default` 或 `plan` 模式下触发一次需要审批的操作。
2. 点击 `批准并改为自动编辑`。
3. 预期：
   - 当前审批通过；
   - session mode 自动切为 `acceptEdits`；
   - 事件流顺序包含 `approval.resolved` + `mode-change`。

### 5) Claude / Codex 双 provider 回归

1. 分别创建 `codex`、`claude` 项目进入工作台。
2. 对两边都执行步骤 2 ~ 4。
3. 预期：
   - 两个 provider 都支持四种 mode 展示和切换；
   - 审批联动行为一致；
   - status/mode-change 同步逻辑一致。

## 常见失败点

- 模式切换成功但刷新后丢失：检查 `RuntimeStateStore` 是否成功写入 `runtime-defaults.json`。
- 审批通过但 mode 未切换：检查 `decision=approve_accept_edits` 是否透传到 `resolveApproval`。
- UI 与实际 mode 不一致：检查 SSE 是否收到 `mode-change`，以及 reducer 的 `modeVersion` 比较逻辑。
- Claude provider 显示未登录：需先在运行环境完成 `claude login` 或注入可用凭证。
