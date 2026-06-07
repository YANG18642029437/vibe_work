# Local Fake Runtime

本地 fake 调试固定三服务分开启动：agent-dialog、control-plane、web。

```bash
./deploy/local-fake/start-agent-dialog.sh
./deploy/local-fake/start-control-plane.sh
./deploy/local-fake/start-web.sh
```

- fake 模式配置在 `deploy/local-fake/.env.*`，不要读取根 `.env`。
- `AGENT_DIALOG_TOKEN` 本地 fake 默认保持为空；control-plane 返回 `runtimeAccess.authMode=none`。
- Web 本地用 `VITE_CONTROL_PLANE_BASE_URL=/api` 走 Vite proxy。
- 工作台主链路必须走 `POST /projects/{projectId}/runtime`。
- 健康检查至少覆盖 `http://127.0.0.1:8787/healthz` 和 `http://127.0.0.1:8080/healthz`。
- fake 如果要跑真实 Codex/Claude，LLM gateway 写入 `.env.agent-dialog`；OpenSandbox/K8s 则由 control-plane 注入。
