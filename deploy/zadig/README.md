# Zadig API-first 构建部署

本目录用于通过 Zadig OpenAPI 触发 server01 的构建加部署工作流。日常操作不进入 Zadig UI，除非 API 不覆盖、API 失败需要人工判定，或用户明确要求查看界面。

## 预期 Zadig 工作流

工作流标识默认：

```text
server01-build-deploy
```

工作流至少包含两个任务：

```text
build-images     zadig-build
deploy-server01  freestyle
```

`build-images` 负责构建并推送：

- `control-plane`
- `web`
- `agent-dialog`

`deploy-server01` 负责执行仓库脚本：

```bash
./deploy/server01-k8s/create-secrets.sh
./deploy/server01-k8s/apply.sh
kubectl -n test rollout restart deployment/vibe-work-control-plane deployment/vibe-work-web
./deploy/server01-k8s/smoke.sh
```

## 环境变量

真实调用必需：

```bash
export ZADIG_BASE_URL="https://zadig.example.com"
export ZADIG_TOKEN="${ZADIG_TOKEN}"
export ZADIG_REPO_NAMESPACE="yangyongxiang"
export ZADIG_REPO_NAME="vibe_work"
```

常用覆盖：

```bash
export ZADIG_PROJECT_KEY="vibe-work"
export ZADIG_WORKFLOW_KEY="server01-build-deploy"
export ZADIG_BUILD_JOB_NAME="build-images"
export ZADIG_DEPLOY_JOB_NAME="deploy-server01"
export ZADIG_IMAGE_TAG="server01-k8s"
export ZADIG_BRANCH="main"
export ZADIG_CODEHOST_NAME="github"
```

`ZADIG_TOKEN` 只允许从环境变量或本地安全配置注入，不要写入仓库文件或命令日志。

## Dry-run

dry-run 会打印请求 URL 和 JSON payload，不调用 Zadig：

```bash
DRY_RUN=1 \
ZADIG_REPO_NAMESPACE=yangyongxiang \
ZADIG_REPO_NAME=vibe_work \
./deploy/zadig/trigger-server01-build-deploy.sh
```

## 触发构建加部署

```bash
ZADIG_BASE_URL=https://zadig.example.com \
ZADIG_TOKEN="${ZADIG_TOKEN}" \
ZADIG_REPO_NAMESPACE=yangyongxiang \
ZADIG_REPO_NAME=vibe_work \
./deploy/zadig/trigger-server01-build-deploy.sh
```

脚本会输出 `task_id=12345` 这类任务编号。拿到 task id 后轮询：

```bash
ZADIG_BASE_URL=https://zadig.example.com \
ZADIG_TOKEN="${ZADIG_TOKEN}" \
ZADIG_TASK_ID=12345 \
./deploy/zadig/poll-task.sh
```

## 验证

```bash
bash deploy/zadig/test-zadig-api-scripts.sh
bash -n deploy/zadig/*.sh
node --check deploy/zadig/build-server01-build-deploy-payload.mjs
```
