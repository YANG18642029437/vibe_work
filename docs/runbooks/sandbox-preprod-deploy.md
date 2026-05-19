# sandbox 准生产部署启动手册

## 适用范围

本手册用于 server01 上的 K8s/OpenSandbox 准生产环境。这里的“准生产”表示部署形态、镜像仓库、K8s Secret 和 OpenSandbox runtime 与生产环境基本一致，只是环境用途仍是测试验证。

## 镜像策略

`agent-dialog` 推荐打包为镜像并推送到镜像仓库，再由 OpenSandbox 创建 sandbox 时拉取。这样 control-plane 不需要关心容器内 Node 依赖安装、Codex CLI 安装和启动脚本细节。

当前镜像仓库约定：

```text
registry: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com
namespace: yangyongxiang
repository: agent-dialog
tag: preprod
```

本地 `deploy/local-k8s/.env.agent-dialog` 可保存 ACR 用户名和本机私有密码，但不要提交 `deploy/local-k8s/.env.agent-dialog`。LLM gateway 不在准生产 `deploy/local-k8s/.env.agent-dialog` 中手工维护；只有 fake sandbox 本地单独启动 `agent-dialog` 且要调真实模型时才需要把 `VIBE_WORK_LLM_GATEWAY_*` 写到 `deploy/local-fake/.env.agent-dialog`。

## 构建与推送 agent-dialog 镜像

```bash
set -a
source deploy/local-k8s/.env.agent-dialog
set +a

dagger call publish-agent-dialog-base-images \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD

dagger call publish-local-k-8-s \
  --source=. \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --tag=preprod \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD \
  --services=agent-dialog
```

Dagger 会先把 OpenSandbox code-interpreter 依赖镜像镜像化到自有仓库，再生成 `agent-dialog-toolchain` 和最终 `agent-dialog` runtime 镜像，避免准生产手工维护 Dockerfile。低频基础层一般只在首次初始化、OpenSandbox base 升级、Codex CLI、pnpm 或 node-gyp 版本变化时发布；如果 base mirror 已存在，只需要重试 toolchain 层，可单独执行：

```bash
dagger call publish-agent-dialog-toolchain-image \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD
```

## control-plane 配置

准生产 `control-plane` 必须使用 OpenSandbox runtime：

```env
VIBE_WORK_SANDBOX_MODE=openSandbox
OPEN_SANDBOX_BASE_URL=...
OPEN_SANDBOX_API_KEY=...
OPEN_SANDBOX_USE_SERVER_PROXY=false
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh
AGENT_DIALOG_IMAGE=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:preprod
AGENT_DIALOG_PORT=8787
```

统一 LLM gateway 也由 control-plane 在创建 sandbox 时注入：

```env
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=...
VIBE_WORK_LLM_GATEWAY_API_KEY=...
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
VIBE_WORK_LLM_GATEWAY_MODELS_JSON=...
```

不要在 control-plane 中派生或注入 provider 兼容变量，例如 `OPENAI_API_KEY`、`OPENAI_BASE_URL`、`VIBE_WORK_ANTHROPIC_AUTH_TOKEN`。这些变量由 agent-dialog 在容器内根据统一 gateway 配置派生。

## agent-dialog 容器必选与可选入参

必选：

```env
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=...
VIBE_WORK_LLM_GATEWAY_API_KEY=...
VIBE_WORK_LLM_GATEWAY_MODELS_JSON=...
```

可选：

```env
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
CONTROL_PLANE_CALLBACK_URL=http://control-plane/internal/agent-dialog/events
CONTROL_PLANE_CALLBACK_TOKEN=...
CONTROL_PLANE_CALLBACK_TIMEOUT_MS=3000
VIBE_WORK_CLAUDE_SOURCE_CONFIG_DIR=/root/.claude
```

callback 缺失或失败时，agent-dialog 的本地 runtime config 仍可读写；只有用户点击“同步配置”时才尝试批量回调 control-plane。

## K8s Secret 建议

server01 上建议将数据库、OpenSandbox、LLM gateway 和 callback token 分开管理为 Secret。示例：

```bash
kubectl -n vibe-work create secret generic vibe-work-control-plane-env \
  --from-literal=CONTROL_PLANE_DB_PASSWORD='...' \
  --from-literal=OPEN_SANDBOX_API_KEY='...' \
  --from-literal=VIBE_WORK_LLM_GATEWAY_API_KEY='...' \
  --from-literal=CONTROL_PLANE_CALLBACK_TOKEN='...'
```

具体 Deployment/Service manifest 以后沉淀到 `deploy/`。当前 runbook 只约束必填环境变量和镜像发布流程。

## 准生产 smoke

部署完成后，在能访问 control-plane 的环境执行：

```bash
bash ./deploy/local-k8s/with-env.sh control-plane ./deploy/local-k8s/smoke-opensandbox.sh --require-agent-dialog
```

预期：

- `sandboxMode=openSandbox`
- `POST /projects/{projectId}/runtime` 返回真实 `opensandboxId`
- `agentDialogPublicBaseUrl/healthz` 返回 `status=ok`
- Web 工作台进入后不再调用 control-plane 的 session/git runtime 变更 API

## 回滚

如果新镜像不可用，将 `AGENT_DIALOG_IMAGE` 临时切回上一版 tag，然后重启 control-plane 或刷新其配置来源。已创建的旧 sandbox 不会自动替换镜像，需要删除或重建对应 sandbox 后生效。
