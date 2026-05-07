# apps/web

`apps/web` 是 Vibe Work 第一版项目工作台前端，使用 React + Vite + TypeScript + shadcn/ui。

当前阶段只实现：

- 项目管理首页。
- 新建项目并固定选择 `codex` / `claude` provider。
- 进入项目工作台时调用 control-plane `POST /projects/{projectId}/session` 创建或恢复唯一运行态。
- 三栏工作台：左侧 agent-dialog 对话，中间 sandbox workspace 文件占位，右侧预览占位。
- Web 运行期消息和 SSE 直连 agent-dialog。

## 本地运行

先启动 agent-dialog 和 control-plane：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

再启动 Web：

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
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
