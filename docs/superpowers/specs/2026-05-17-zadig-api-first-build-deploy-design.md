# Zadig API-first 构建部署设计

日期：2026-05-17
状态：已确认
关联模块：`deploy/zadig`、`deploy/server01-k8s`

## 目标

为 server01 部署建立一条 Zadig API-first 的构建加部署流程。用户或后续 AI 不进入 Zadig UI 操作日常发布，而是通过 Zadig OpenAPI 触发工作流、轮询任务状态并查看结果。

目标工作流命名为 `server01-build-deploy`，包含两个阶段：

```text
API 触发 Zadig workflow
  -> build-images：构建并推送 control-plane、web、agent-dialog 镜像
  -> deploy-server01：执行 server01 K8s 部署脚本并 smoke
```

## 设计取舍

构建阶段使用 Zadig `zadig-build` 任务，触发 API payload 传入 registry、repo、branch、service module 和 `IMAGE_TAG`。默认 service module 为：

- `control-plane`
- `web`
- `agent-dialog`

部署阶段使用 Zadig `freestyle` 通用任务，而不是单纯 `custom-deploy`。原因是本项目部署不只是替换两个 Deployment 镜像，还需要：

- 创建或更新 `vibe-work-control-plane-secret`
- 创建或更新 ACR `imagePullSecret`
- 应用 ConfigMap 与 Service/Deployment manifest
- 重启 `vibe-work-control-plane` 和 `vibe-work-web`
- 运行 `deploy/server01-k8s/smoke.sh`
- 让 `AGENT_DIALOG_IMAGE` 进入 control-plane 的 OpenSandbox runtime 配置

`agent-dialog` 不是常驻 K8s Deployment，而是 control-plane 创建 OpenSandbox sandbox 时使用的 runtime 镜像，因此仅用 Zadig Kubernetes 部署任务无法覆盖完整发布语义。

## API 边界

脚本只调用 Zadig API：

- `POST /openapi/workflows/custom/task`：触发 `server01-build-deploy`
- `GET /openapi/workflows/custom/task?taskId=12345&workflowKey=server01-build-deploy`：查询任务详情和阶段状态

认证通过 `Authorization: Bearer ${ZADIG_TOKEN}`，token 只从环境变量读取，禁止写入仓库、文档正文和日志。

## 文件布局

```text
deploy/zadig/
  README.md
  build-server01-build-deploy-payload.mjs
  trigger-server01-build-deploy.sh
  poll-task.sh
  test-zadig-api-scripts.sh
```

## 环境变量

必需变量：

- `ZADIG_BASE_URL`：Zadig 访问地址，例如 `http://zadig.example.com`
- `ZADIG_TOKEN`：Zadig API token
- `ZADIG_REPO_NAMESPACE`：代码库 namespace / owner
- `ZADIG_REPO_NAME`：代码库名称，默认可使用 `vibe_work`

常用可覆盖变量：

- `ZADIG_PROJECT_KEY`：默认 `vibe-work`
- `ZADIG_WORKFLOW_KEY`：默认 `server01-build-deploy`
- `ZADIG_BUILD_JOB_NAME`：默认 `build-images`
- `ZADIG_DEPLOY_JOB_NAME`：默认 `deploy-server01`
- `ZADIG_IMAGE_TAG`：默认 `server01-k8s`
- `ZADIG_REGISTRY`：默认阿里云 ACR 地址
- `ZADIG_CODEHOST_NAME`：默认 `github`
- `ZADIG_BRANCH`：默认当前 git 分支，无法识别时为 `main`
- `ZADIG_SERVICE_NAME`：默认 `vibe-work`

## 运行方式

dry-run 只打印请求 URL 和 JSON payload，不调用 Zadig：

```bash
DRY_RUN=1 ./deploy/zadig/trigger-server01-build-deploy.sh
```

真实触发：

```bash
ZADIG_BASE_URL=https://zadig.example.com \
ZADIG_TOKEN=*** \
ZADIG_REPO_NAMESPACE=yangyongxiang \
ZADIG_REPO_NAME=vibe_work \
./deploy/zadig/trigger-server01-build-deploy.sh
```

轮询：

```bash
ZADIG_BASE_URL=https://zadig.example.com \
ZADIG_TOKEN=*** \
ZADIG_TASK_ID=12345 \
./deploy/zadig/poll-task.sh
```

## 错误处理

- 缺少真实调用必需变量时，脚本直接失败并说明缺失变量名。
- dry-run 模式允许不提供 token，但仍生成完整 payload，便于审查。
- 轮询脚本遇到 `passed` 返回 0，遇到 `failed`、`timeout`、`cancelled` 返回非 0。
- API 响应不是合法 JSON、没有 `task_id` 或状态字段时，脚本返回非 0。

## 验证

最小验证覆盖：

- `test-zadig-api-scripts.sh` 验证 payload 结构、三类 service module、freestyle 部署 job 和 dry-run 输出。
- `bash -n deploy/zadig/*.sh`
- `node --check deploy/zadig/build-server01-build-deploy-payload.mjs`
