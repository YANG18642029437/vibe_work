# Codex Sandbox 网络与端口运行修复设计

日期：2026-05-16  
状态：设计确认，待实施  
关联模块：`apps/agent-dialog`、`deploy/opensandbox`、`docs/runbooks`

## 背景

在本地 fake runtime 中，Codex agent 通过 `agent-dialog` 启动 `codex app-server --listen stdio://`，再由 Codex tool 执行 `npm install`、`npm run dev` 等项目命令。当前用户工作区出现两类失败：

1. `npm ping` / `npm view vite version` 返回 `getaddrinfo ENOTFOUND registry.npmjs.org`。
2. `npm run dev` / `npx vite --host 127.0.0.1 --port 5173` 返回 `listen EPERM: operation not permitted`。

这两个现象都发生在 Codex app-server 的命令执行 sandbox 内，不是底部 terminal 的 `node-pty` 进程问题。

## yepanywhere 对照

yepanywhere 的 Codex provider 也使用 `codex app-server --listen stdio://`，并在 `thread/start` / `thread/resume` 里显式传入 `approvalPolicy` 和 `sandbox`。其核心边界是：

- `bypassPermissions` 对应 `approvalPolicy=never`、`sandbox=danger-full-access`。
- 普通自动编辑/默认模式仍可使用较收敛的 sandbox。
- yepanywhere 运行在用户宿主开发环境，命令出网和端口监听依赖宿主机权限。

vibe_work 与 yepanywhere 的差异是：`agent-dialog` 目标运行在 OpenSandbox 容器内，外层 sandbox 已经提供隔离边界。因此 OpenSandbox 启动脚本已设置：

```bash
export CODEX_SANDBOX_MODE="${CODEX_SANDBOX_MODE:-danger-full-access}"
```

问题只剩本地 fake runtime 的 `agent-dialog` 未注入该变量，代码又默认回落为 `workspace-write`，导致 Codex 内层 sandbox 阻断网络和端口 listen。

## 设计结论

`agent-dialog` 的 Codex app-server 默认 sandbox mode 从 `workspace-write` 改为 `danger-full-access`。

理由：

1. 本项目的安全边界是 OpenSandbox / fake workspace，而不是 Codex 内层 sandbox。
2. 预览初始化需要 AI 能够安装依赖、启动 dev server、监听本地端口。
3. OpenSandbox 准生产链路已经采用相同默认值，本次是把 fake/local 与容器链路对齐。
4. 仍保留 `CODEX_SANDBOX_MODE=read-only|workspace-write|danger-full-access` 显式覆盖，方便安全 smoke 或诊断。

## 非目标

本次不做：

1. 自研 npm registry 代理。
2. 改造 OpenSandbox 端口暴露模型。
3. 让底部 terminal 接管 Codex tool command。
4. 改变 `plan` 模式的文件修改审批语义。
5. 修改 yepanywhere 源码。

## 验收

1. 单元测试证明未设置 `CODEX_SANDBOX_MODE` 时默认 `danger-full-access`。
2. 单元测试证明显式 `CODEX_SANDBOX_MODE=workspace-write/read-only` 仍能覆盖。
3. `.env.agent-dialog.example` 和 fake local runbook 说明该配置仅用于 fake/local；OpenSandbox 由 control-plane / startup script 注入。
4. 重新启动本地 `agent-dialog` 后，当前项目的 Codex tool command 不再因内层 sandbox 返回 `listen EPERM`。
