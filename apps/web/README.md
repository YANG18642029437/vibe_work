# apps/web

`apps/web` 是 Vibe Work 第一版项目工作台前端，使用 React + Vite + TypeScript + shadcn/ui。

当前阶段只实现：

- 项目管理首页。
- 新建项目并固定选择 `codex` / `claude` provider。
- 进入项目工作台时调用 control-plane `POST /projects/{projectId}/runtime` 创建或恢复 sandbox runtime。
- runtime 就绪后由 Web 直接调用 agent-dialog 创建或恢复 agent session。
- 三栏工作台：左侧 agent-dialog 对话，中间 sandbox workspace 文件占位，右侧预览占位。
- Web 运行期消息和 SSE 直连 agent-dialog。

## 本地运行

先启动 agent-dialog 和 control-plane：

```bash
./deploy/local-fake/start-agent-dialog.sh
./deploy/local-fake/start-control-plane.sh
```

再启动 Web：

```bash
./deploy/local-fake/start-web.sh
```

浏览器打开：

```text
http://127.0.0.1:5173
```

Vite dev server 会把 `/api/*` 代理到本地 control-plane `http://127.0.0.1:8080`。

## 验证命令

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
```
