# Zadig API-first Build Deploy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建一组 Zadig API-first 脚本，用 API 触发 server01 构建加部署工作流并轮询结果。

**Architecture:** `deploy/zadig/build-server01-build-deploy-payload.mjs` 负责生成 OpenAPI payload，`trigger-server01-build-deploy.sh` 负责 dry-run 或调用 `POST /openapi/workflows/custom/task`，`poll-task.sh` 负责查询任务状态。部署动作仍由 Zadig 工作流中的 `freestyle` job 执行 `deploy/server01-k8s` 现有脚本。

**Tech Stack:** Bash、Node.js 标准库、Zadig OpenAPI、Kubernetes 部署脚本。

---

### Task 1: 写入脚本测试

**Files:**
- Create: `deploy/zadig/test-zadig-api-scripts.sh`

- [x] **Step 1: 写 failing test**

测试调用尚不存在的 `build-server01-build-deploy-payload.mjs` 和 `trigger-server01-build-deploy.sh`，验证 payload 中的 project、workflow、build job、deploy job 和 service modules。

- [x] **Step 2: 运行测试确认失败**

Run: `bash deploy/zadig/test-zadig-api-scripts.sh`

Expected: FAIL，错误为找不到 `deploy/zadig/build-server01-build-deploy-payload.mjs`。

### Task 2: 实现 payload 生成器

**Files:**
- Create: `deploy/zadig/build-server01-build-deploy-payload.mjs`

- [x] **Step 1: 用 Node.js 读取环境变量**

实现默认值：

```text
ZADIG_PROJECT_KEY=vibe-work
ZADIG_WORKFLOW_KEY=server01-build-deploy
ZADIG_BUILD_JOB_NAME=build-images
ZADIG_DEPLOY_JOB_NAME=deploy-server01
ZADIG_IMAGE_TAG=server01-k8s
ZADIG_REGISTRY=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com
ZADIG_CODEHOST_NAME=github
ZADIG_BRANCH=当前 git 分支，无法识别时使用 main
ZADIG_SERVICE_NAME=vibe-work
ZADIG_SERVICE_MODULES=control-plane,web,agent-dialog
```

- [x] **Step 2: 输出 Zadig workflow task payload**

payload 包含 `parameters` 中的 `IMAGE_TAG`，`inputs` 中的 `zadig-build` 和 `freestyle` 两个 job。

### Task 3: 实现触发脚本

**Files:**
- Create: `deploy/zadig/trigger-server01-build-deploy.sh`

- [x] **Step 1: 支持 dry-run**

`DRY_RUN=1` 时输出请求方法、URL 和 payload，不调用网络。

- [x] **Step 2: 支持真实 API 调用**

真实调用要求 `ZADIG_BASE_URL`、`ZADIG_TOKEN`，并从响应中解析 `task_id`。

### Task 4: 实现轮询脚本

**Files:**
- Create: `deploy/zadig/poll-task.sh`

- [x] **Step 1: 查询任务详情**

调用 `GET /openapi/workflows/custom/task?taskId=12345&workflowKey=server01-build-deploy`。

- [x] **Step 2: 处理终态**

`passed` 返回 0；`failed`、`timeout`、`cancelled` 返回 1；其他状态继续等待直到超时。

### Task 5: 写使用文档并登记入口

**Files:**
- Create: `deploy/zadig/README.md`
- Modify: `README.md`
- Modify: `deploy/server01-k8s/README.md`

- [x] **Step 1: 写 API-first 使用说明**

说明 Zadig workflow 预期结构、环境变量、dry-run、触发和轮询命令。

- [x] **Step 2: 在项目 README 登记**

新增 `deploy/zadig/` 目录说明。

### Task 6: 验证

**Files:**
- Verify: `deploy/zadig/*`

- [x] **Step 1: 运行脚本测试**

Run: `bash deploy/zadig/test-zadig-api-scripts.sh`

Expected: PASS。

- [x] **Step 2: 运行语法检查**

Run:

```bash
bash -n deploy/zadig/*.sh
node --check deploy/zadig/build-server01-build-deploy-payload.mjs
```

Expected: exit 0。
