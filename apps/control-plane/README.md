# control-plane

K8s sandbox 控制面（TypeScript + Fastify）。

当前实现通过 `kube-apiserver proxy` 访问 sandbox 内的 runtime-agent，不依赖宿主机到 Pod IP/NodePort 的直连网络。

## 环境变量

- `CONTROL_PLANE_HOST`（默认 `0.0.0.0`）
- `CONTROL_PLANE_PORT`（默认 `8317`）
- `SANDBOX_NAMESPACE`（默认 `vibe-work`）
- `RUNTIME_AGENT_PORT`（默认 `8080`）
- `RUNTIME_AGENT_IMAGE`（默认 `vibe-work-runtime-agent:local`）
- `SANDBOX_GC_INTERVAL_MS`（默认 `60000`，小于等于 `0` 时禁用后台 TTL GC）

## 本地运行

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
pnpm install
CONTROL_PLANE_PORT=8337 pnpm --filter @vibe-work/control-plane start
```

启动后可用接口：

- `POST /projects`
- `GET /projects`
- `GET /projects/:id`
- `POST /projects/:id/tasks`
- `GET /projects/:id/tasks`
- `GET /tasks/:id`
- `PATCH /tasks/:id`
- `POST /tasks/:id/run-command`
- `POST /tasks/:id/ai-plan`
- `POST /tasks/:id/ai-run`
- `GET /tasks/:id/logs`
- `POST /sandboxes`
- `GET /sandboxes/:id`
- `DELETE /sandboxes/:id`
- `POST /sandboxes/:id/files/write`
- `GET /sandboxes/:id/files/read`
- `GET /sandboxes/:id/files/list`
- `POST /sandboxes/:id/exec`
- `GET /sandboxes/:id/logs`
