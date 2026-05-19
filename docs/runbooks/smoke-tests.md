# Smoke Tests

## 作用

本文件记录 `vibe_work` 端到端 smoke 验收入口。详细当前状态仍以脚本和 README 为准。

## 前置服务

fake runtime 常用前置：

```bash
./deploy/local-fake/start-agent-dialog.sh
./deploy/local-fake/start-control-plane.sh
```

Web 本地查看：

```bash
./deploy/local-fake/start-web.sh
```

## Session runtime smoke

脚本：`deploy/local-fake/smoke-session-runtime.sh`

```bash
bash ./deploy/local-fake/smoke-session-runtime.sh
```

验证内容：

1. 创建项目与 session。
2. browser A 建立 SSE 并发送消息。
3. 使用 `Last-Event-ID` 验证 replay。
4. browser B 触发 `browser.takeover`。
5. 接管后继续发送消息。

## Workbench runtime smoke

脚本：`deploy/local-fake/smoke-workbench-runtime.sh`

```bash
bash ./deploy/local-fake/smoke-workbench-runtime.sh
```

验证内容：

1. workspace 文件树和文件读取。
2. preview descriptor。
3. SSE、approval demo、transcript。
4. session restore。

## OpenSandbox smoke

脚本：`deploy/local-k8s/smoke-opensandbox.sh`

```bash
IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s \
  --source=. \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --tag="${IMAGE_TAG}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD \
  --services=agent-dialog

VIBE_WORK_SANDBOX_MODE=openSandbox \
OPEN_SANDBOX_BASE_URL=http://127.0.0.1:8081 \
OPEN_SANDBOX_USE_SERVER_PROXY=false \
AGENT_DIALOG_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog:${IMAGE_TAG}" \
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh \
OPEN_SANDBOX_CODEX_SANDBOX_MODE=danger-full-access \
AGENT_DIALOG_PORT=8080 \
bash ./deploy/local-k8s/with-env.sh control-plane ./deploy/local-k8s/smoke-opensandbox.sh --require-agent-dialog
```

## CLIProxy 网关 smoke

当 `agent-dialog` 需要统一通过 CLIProxy 访问模型时，用户侧只维护统一 gateway 配置。fake 本地如果是单独启动本机 `agent-dialog`，需要写入 `deploy/local-fake/.env.agent-dialog`；OpenSandbox/准生产则写入 `deploy/local-k8s/.env.control-plane`，由 control-plane 创建 sandbox 时注入：

```bash
VIBE_WORK_LLM_GATEWAY_ENABLED=true
VIBE_WORK_LLM_GATEWAY_BASE_URL=http://127.0.0.1:31317
VIBE_WORK_LLM_GATEWAY_API_KEY=<your-key>
VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS=60000
VIBE_WORK_LLM_GATEWAY_MODELS_JSON='[{"id":"gpt-5.5","provider":"codex","runnerMode":"codex_app_server"},{"id":"gpt-5.5","provider":"claude","runnerMode":"claude_sdk"}]'
```

`OPENAI_*`、`ANTHROPIC_*` 和 `VIBE_WORK_ANTHROPIC_*` 由 agent-dialog 内部派生，不作为用户侧必填项维护。

验收步骤：

1. `codex` 项目发送消息成功（`gpt-5.5`）。
2. 切模型到 `deepseek-chat`、`kimi-k2` 并发送消息成功。
3. `claude` 项目发送消息成功（Claude 协议路径）。
4. 修改前先询问模式下触发审批卡，验证“允许/拒绝/批准并改为自动编辑”。

## 常见失败点

- `agent-dialog` 未启动或端口不匹配。
- control-plane 没有通过 `deploy/local-fake/with-env.sh` 加载 JDK 21 和环境变量。
- OpenSandbox server 未启动或镜像未构建。
- 真实 Codex/Claude provider 缺少必要 API key 环境变量。
- CLIProxy 返回 `401 invalid api key`：先确认 `agent-dialog` 启动日志里 `gateway config loaded.enabled=true`，再检查 `VIBE_WORK_LLM_GATEWAY_API_KEY`。
- CLIProxy 返回 `unknown provider for model`：该模型未在网关配置路由，先改用已映射模型。
- CLIProxy 返回超时或 `504`：网关上游不可达，先检查 CLIProxy 和上游模型供应商状态。
