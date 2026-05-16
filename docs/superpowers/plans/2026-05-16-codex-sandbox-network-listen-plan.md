# Codex Sandbox 网络与端口运行修复 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 `agent-dialog` fake/local 与 OpenSandbox 链路默认允许 Codex tool 执行 `npm install` 和启动 dev server，同时保留显式 sandbox mode 覆盖。

**Architecture:** 将 Codex app-server runner 的默认 sandbox mode 从 `workspace-write` 调整为 `danger-full-access`，并通过测试锁定默认值和覆盖行为。文档补充 fake/local 与 OpenSandbox 的配置边界，避免后续误以为需要在容器模式手工配置。

**Tech Stack:** TypeScript, Vitest, Codex app-server JSON-RPC, shell env config.

---

### Task 1: 锁定 Codex sandbox mode 默认行为

**Files:**
- Modify: `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts`
- Modify: `apps/agent-dialog/src/providers/codex-app-server-provider.ts`

- [x] **Step 1: Write the failing test**

在 `apps/agent-dialog/tests/providers/codex-app-server-provider-contract.test.ts` 的 import 中加入 `resolveCodexSandboxMode`，并新增测试：

```ts
it("defaults codex app-server sandbox to danger-full-access for sandbox runtime", () => {
  expect(resolveCodexSandboxMode(undefined)).toBe("danger-full-access");
});

it("keeps explicit codex sandbox mode overrides", () => {
  expect(resolveCodexSandboxMode("read-only")).toBe("read-only");
  expect(resolveCodexSandboxMode("workspace-write")).toBe("workspace-write");
  expect(resolveCodexSandboxMode("danger-full-access")).toBe("danger-full-access");
});
```

- [x] **Step 2: Run test to verify it fails**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/providers/codex-app-server-provider-contract.test.ts
```

Expected: FAIL，因为 `resolveCodexSandboxMode` 尚未导出，或默认值仍是 `workspace-write`。

- [x] **Step 3: Write minimal implementation**

在 `apps/agent-dialog/src/providers/codex-app-server-provider.ts` 中导出该函数，并把 fallback 改为 `danger-full-access`：

```ts
export function resolveCodexSandboxMode(value: string | undefined): "read-only" | "workspace-write" | "danger-full-access" {
  if (value === "read-only" || value === "workspace-write" || value === "danger-full-access") {
    return value;
  }
  return "danger-full-access";
}
```

- [x] **Step 4: Run focused test to verify it passes**

Run:

```bash
pnpm --dir apps/agent-dialog test -- tests/providers/codex-app-server-provider-contract.test.ts
```

Expected: PASS.

### Task 2: 配置与文档同步

**Files:**
- Modify: `.env.agent-dialog.example`
- Modify: `docs/runbooks/fake-local-dev.md`
- Modify: `README.md`

- [x] **Step 1: Document fake/local env**

在 `.env.agent-dialog.example` 增加：

```env
# fake sandbox 本地调试 Codex provider 时默认关闭 Codex 内层 sandbox。
# 原因：本项目的隔离边界是 fake workspace / OpenSandbox；预览初始化需要 npm install 和 dev server 监听端口。
# 如需安全 smoke，可显式改为 read-only 或 workspace-write。
# OpenSandbox 模式由 control-plane/startup script 注入，不需要手工维护。
CODEX_SANDBOX_MODE=danger-full-access
```

- [x] **Step 2: Update runbook**

在 `docs/runbooks/fake-local-dev.md` 的 agent-dialog 启动说明中补充：fake/local 推荐 `CODEX_SANDBOX_MODE=danger-full-access`，否则 Codex tool command 可能无法访问 npm registry 或启动本地端口。

- [x] **Step 3: Update README**

在 README 的 CLIProxy / fake sandbox 说明中补充同样边界：OpenSandbox 由 control-plane 注入，本地 fake 由 `.env.agent-dialog.example` 提供默认值。

### Task 3: 验证与本地服务重启

**Files:**
- No code files beyond Task 1/2.

- [x] **Step 1: Run verification**

Run:

```bash
pnpm --dir apps/agent-dialog typecheck && pnpm --dir apps/agent-dialog test
```

Expected: all tests pass.

- [x] **Step 2: Restart local agent-dialog**

如果本地 `8787` 已有旧 `agent-dialog` 进程，终止旧进程并使用：

```bash
./scripts/dev/start-agent-dialog.sh
```

Expected: 新进程继承 `.env.agent-dialog` 或代码默认的 `danger-full-access`。

- [x] **Step 3: Manual smoke**

在当前项目工作台让 Codex 执行：

```bash
npm ping
npm view vite version
npx vite --host 127.0.0.1 --port 5173
```

Expected: 不再出现 `getaddrinfo ENOTFOUND registry.npmjs.org` 或 `listen EPERM`。如果 npm registry 仍失败，则问题进入外层网络/DNS，而不是 Codex 内层 sandbox。
