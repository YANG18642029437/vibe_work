# fake 本地调试启动手册

## 适用范围

本手册用于本机 fake sandbox 调试。目标是让 `web`、`control-plane`、`agent-dialog` 三个服务分开启动，但工作台进入后只通过 `/runtime` 启动 sandbox，并直接访问 `agent-dialog`。

## 前置条件

- 已安装 JDK 21、Maven、Node.js、pnpm。
- `deploy/local-fake/` 存在三份本地配置：`.env.control-plane`、`.env.agent-dialog`、`.env.web`。
- `VIBE_WORK_JAVA_HOME` 不写入 `.env.<service>`。如本机不使用默认 JDK 21 路径，在 shell 中临时导出。

首次准备：

```bash
cp .env.control-plane.example deploy/local-fake/.env.control-plane
cp .env.agent-dialog.example deploy/local-fake/.env.agent-dialog
cp .env.web.example deploy/local-fake/.env.web
```

## 配置要点

`deploy/local-fake/.env.control-plane`：

```env
VIBE_WORK_SANDBOX_MODE=fakeSandbox
VIBE_WORK_FAKE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
VIBE_WORK_FAKE_PREVIEW_PORT=0
```

`VIBE_WORK_FAKE_PREVIEW_PORT=0` 表示 fake sandbox 不默认声明预览端口。只有用户或 agent 明确启动服务后，预览才应该按指定端口检查。

`deploy/local-fake/.env.agent-dialog` 本地默认只需要服务端口。fake sandbox 是浏览器直连本机 `agent-dialog` 的测试链路，`AGENT_DIALOG_TOKEN` 必须保持为空；否则 control-plane 仍返回 `runtimeAccess.authMode=none`，Web 不会携带 Bearer token，创建 agent-dialog session 会得到 `UNAUTHORIZED`。统一 LLM gateway、callback URL、callback token 在准生产 sandbox 中由 control-plane 注入。

只有一种例外：**fake sandbox 模式下，如果本机单独启动的 `agent-dialog` 要调真实 Codex/Claude provider，就需要在 `deploy/local-fake/.env.agent-dialog` 里配置统一 LLM gateway**。原因是 fake 模式不会真的创建 sandbox 容器，control-plane 没有机会把 env 注入给本机 `agent-dialog`。

```env
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=http://127.0.0.1:31317
VIBE_WORK_LLM_GATEWAY_API_KEY=<your-gateway-key>
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
VIBE_WORK_LLM_GATEWAY_MODELS_JSON='[{"id":"gpt-5.5","label":"GPT-5.5","provider":"codex","runnerMode":"codex_app_server"},{"id":"gpt-5.5","label":"GPT-5.5","provider":"claude","runnerMode":"claude_sdk"}]'
```

只测 Web/control-plane/agent-dialog 链路或使用 fake provider 时，不需要开启这组配置。

fake sandbox 本地调试真实 Codex app-server 时，推荐让 Codex 内层 sandbox 使用 `danger-full-access`：

```env
CODEX_SANDBOX_MODE=danger-full-access
```

原因是本项目的隔离边界在 fake workspace / OpenSandbox，预览初始化需要 Codex tool command 执行 `npm install` 并启动 dev server 监听本地端口。若该值回落到 `workspace-write` 或 `read-only`，可能出现 `getaddrinfo ENOTFOUND registry.npmjs.org`、`listen EPERM: operation not permitted`。准生产/OpenSandbox 模式由 control-plane 创建 sandbox 时注入该变量，不需要在 `deploy/local-fake/.env.agent-dialog` 手工维护。

`deploy/local-fake/.env.web` 保持：

```env
VITE_CONTROL_PLANE_BASE_URL=/api
VITE_AGENT_DIALOG_BASE_URL=http://127.0.0.1:8787
```

本地浏览器推荐使用 `/api` 走 Vite proxy，避免 `127.0.0.1:5173` 直接跨域请求 `127.0.0.1:8080` 时触发 CORS。

## 启动顺序

终端 A 启动 `agent-dialog`：

```bash
./deploy/local-fake/start-agent-dialog.sh
```

终端 B 启动 `control-plane`：

```bash
./deploy/local-fake/start-control-plane.sh
```

终端 C 启动 `web`：

```bash
./deploy/local-fake/start-web.sh
```

浏览器访问：

```text
http://127.0.0.1:5173
```

## API smoke

```bash
curl -fsS http://127.0.0.1:8787/healthz
curl -fsS http://127.0.0.1:8080/healthz
```

创建项目：

```bash
project_json="$(
  curl -fsS -X POST http://127.0.0.1:8080/projects \
    -H 'content-type: application/json' \
    -d '{"name":"Fake Runtime App","description":"local fake","provider":"codex"}'
)"
project_id="$(node -e 'const j=JSON.parse(process.argv[1]); process.stdout.write(j.data.projectId)' "$project_json")"
```

进入工作台前启动 runtime：

```bash
curl -fsS -X POST "http://127.0.0.1:8080/projects/${project_id}/runtime" \
  -H 'content-type: application/json' \
  -d '{"browserClientId":"browser_fake_smoke"}'
```

预期返回：

- `sandbox.sandboxStatus=ready`
- `sandbox.agentDialogPublicBaseUrl=http://127.0.0.1:8787`
- 不新增 control-plane owned agent session

## Runtime Config 验收

在工作台版本控制页保存 remote 后，配置会写入当前 sandbox 的：

```text
.agent-state/runtime-configs/index.json
.agent-state/runtime-configs/safe/
.agent-state/runtime-configs/secrets/
```

初期 secret 以明文保存。点击“同步配置”时，`agent-dialog` 会批量回调 control-plane；本地未配置 callback 时会标记为 `disabled`，但不影响当前 sandbox 使用。

## 常见问题

- `control-plane` 启动失败并提示数据库连接错误：检查 `deploy/local-fake/.env.control-plane` 的 `CONTROL_PLANE_DB_*`。
- 工作台卡在运行环境创建：检查 `POST /projects/{projectId}/runtime` 是否返回 `ready`。
- agent-dialog 请求 404：确认 Web 拿到的是当前 runtime 返回的 `agentDialogPublicBaseUrl`。
