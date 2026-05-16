# Task 3 Web 项目管理和工作台阶段总结

## 完成内容

- 新增 `apps/web`，使用 React + Vite + TypeScript + shadcn/ui。
- 初始化 shadcn/ui，并安装第一版需要的 `button`、`dialog`、`field`、`toggle-group`、`sidebar`、`resizable`、`tabs`、`sonner` 等组件。
- 实现项目管理首页：
  - 左侧只保留产品标识、`项目管理` 和 `新建项目`。
  - 主区域展示项目搜索、状态筛选、项目卡片列表。
  - 新建项目时必须选择 `codex` 或 `claude`，创建后不在 Web 提供修改入口。
  - 创建项目只调用 `POST /projects`，不创建 sandbox/session。
- 实现项目工作台：
  - 进入 `/projects/:projectId` 后调用 `POST /projects/{projectId}/session`。
  - 使用 `sessionStorage` 生成 `browserClientId`。
  - control-plane 返回 `ProjectSessionView` 后，Web 直连 sandbox 暴露的 agent-dialog SSE。
  - 三栏布局为左侧对话、中间 workspace 文件占位、右侧预览占位。
  - 收到 `browser_takeover` 后关闭当前运行态 UI，禁用 composer，并提示“该项目已在另一个浏览器中打开”。
- 实现 AgentEvent reducer，覆盖 assistant delta 合并、complete、browser takeover、file changed、approval 等基础状态归并。
- Vite dev server 将 `/api/*` 代理到 `http://127.0.0.1:8080`，避免 Web 调 control-plane 的本地 CORS 问题。

## 验证命令

```bash
pnpm --dir apps/web test
pnpm --dir apps/web typecheck
pnpm --dir apps/web lint
pnpm --dir apps/web build
pnpm --dir apps/agent-dialog test
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

本阶段还完成了一次本地三服务 smoke：

- `pnpm --dir apps/web dev --host 127.0.0.1 --port 5173`
- 通过 Web dev server `/api` 代理调用 `POST /projects`，返回 `sandboxStatus=not_started`。
- 继续调用 `POST /projects/{projectId}/session`，返回 `sessionStatus=ready`、`sandboxStatus=ready`。
- 直连 `agent-dialog /messages` 发送消息，返回 `accepted=true`。
- 使用 `curl -N` 订阅 SSE，收到 `connected`、`run_started`、`user_message`、`assistant_delta`、`assistant_message`、`complete`。

## 当前边界

- 预览能力只保留占位，不调用端口发现或 preview API。
- 文件树只展示 workspace 路径和变更占位，真实文件枚举后续随 OpenSandbox 文件能力补齐。
- Web 不设计 token，内部 MVP 阶段 `runtimeAccess.authMode=none`。
- 当前项目数据仍由 control-plane 内存仓库保存，重启 control-plane 后项目列表会丢失。
