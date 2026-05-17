# server01-k8s 部署配置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建 `deploy/server01-k8s/`，用于部署 `vibe_work` 到 server01 的 `test` namespace。

**Architecture:** 基于 `deploy/local-k8s/` 复制脚本结构，改成 server01 专用 env、manifest、Service 名称和 NodePort，复用目标集群已有中间件。

**Tech Stack:** Bash、Kustomize、Kubernetes manifest、NGINX。

---

### Task 1: 创建部署目录

**Files:**
- Create: `deploy/server01-k8s/`

- [x] 复制 `deploy/local-k8s/` 为 `deploy/server01-k8s/`。
- [x] 删除 server01 不需要的 `postgres.yaml` 和 OpenSandbox 安装脚本。

### Task 2: 写入 server01 配置

**Files:**
- Modify: `deploy/server01-k8s/.env.control-plane`
- Modify: `deploy/server01-k8s/.env.agent-dialog`
- Modify: `deploy/server01-k8s/.env.web`

- [x] 配置 namespace `test`、registry `61.184.12.127:30500`、tag `server01-k8s`。
- [x] 配置 middleware PostgreSQL、OpenSandbox、CLIProxyAPI、OpenEBS 和 Web NodePort。
- [x] 保证实际 `.env.*` 不留空值或 `REPLACE_WITH_*` 占位。

### Task 3: 改造 Kubernetes manifest

**Files:**
- Modify: `deploy/server01-k8s/k8s/*`

- [x] 资源 namespace 改为 `test`。
- [x] Deployment/Service 命名改为 `vibe-work-control-plane` 和 `vibe-work-web`。
- [x] Web Service 改为 NodePort `30086`。
- [x] 新增 Web NGINX ConfigMap，代理 `/api/` 和 `/opensandbox/`。

### Task 4: 改造脚本

**Files:**
- Modify: `deploy/server01-k8s/build-push-images.sh`
- Modify: `deploy/server01-k8s/create-secrets.sh`
- Modify: `deploy/server01-k8s/apply.sh`
- Modify: `deploy/server01-k8s/smoke.sh`

- [x] build 脚本默认 tag `server01-k8s`。
- [x] Secret 脚本默认不创建 imagePullSecret。
- [x] apply/smoke 脚本使用 server01 资源名和 namespace。

### Task 5: 验证

**Files:**
- Verify: `deploy/server01-k8s`

- [x] `bash -n deploy/server01-k8s/*.sh`
- [x] `kubectl kustomize deploy/server01-k8s/k8s`
- [x] 检查 server01 `.env.*` 无空值/占位。
- [x] 检查 manifest 不误引用 `vibe-work` namespace、本地 StorageClass 或本地 Service。
