# 部署形态配置目录收敛 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将实际 `.env.<service>`、启动脚本、部署脚本和 smoke 脚本按部署形态迁入 `deploy/local-fake/` 与 `deploy/local-k8s/`，根目录只保留全量 `.env.*.example`。

**Architecture:** 每个部署形态拥有自己的 `with-env.sh` 和脚本入口，默认读取同目录 `.env.<service>`。根目录 example 作为配置字典，不直接参与运行。

**Tech Stack:** Bash、Kustomize、Markdown、现有 Dockerfile/K8s manifest。

---

### Task 1: 结构回归检查

**Files:**
- Verify: `deploy/local-fake/with-env.sh`
- Verify: `deploy/local-k8s/with-env.sh`

- [ ] **Step 1: 先运行失败检查**

```bash
test -x deploy/local-fake/with-env.sh
```

Expected: FAIL，因为脚本尚未迁移。

- [ ] **Step 2: 迁移后重复运行**

```bash
test -x deploy/local-fake/with-env.sh
test -x deploy/local-k8s/with-env.sh
```

Expected: PASS。

### Task 2: 迁移 fake 本地部署入口

**Files:**
- Move: `scripts/with-env.sh` -> `deploy/local-fake/with-env.sh`
- Move: `scripts/dev/check-env.sh` -> `deploy/local-fake/check-env.sh`
- Move: `scripts/dev/start-agent-dialog.sh` -> `deploy/local-fake/start-agent-dialog.sh`
- Move: `scripts/dev/start-control-plane.sh` -> `deploy/local-fake/start-control-plane.sh`
- Move: `scripts/dev/start-web.sh` -> `deploy/local-fake/start-web.sh`
- Move: `scripts/dev/fix-node-pty-permissions.sh` -> `deploy/local-fake/fix-node-pty-permissions.sh`
- Move: `examples/smoke-session-runtime.sh` -> `deploy/local-fake/smoke-session-runtime.sh`
- Move: `examples/smoke-workbench-runtime.sh` -> `deploy/local-fake/smoke-workbench-runtime.sh`

- [ ] **Step 1: 移动文件**

Use `mv` for path-only moves.

- [ ] **Step 2: 修改 fake `with-env.sh`**

Set `ROOT_DIR` to the repository root with `../..` and `DEPLOY_DIR` to the script directory. Resolve env file as `${DEPLOY_DIR}/.env.${SERVICE_NAME}`.

- [ ] **Step 3: 修改 fake 启动脚本**

All scripts compute repository root through `../..` and call `deploy/local-fake/with-env.sh` plus sibling helper scripts.

### Task 3: 迁移 local-k8s 部署入口

**Files:**
- Copy/Create: `deploy/local-k8s/with-env.sh`
- Move: `scripts/deploy/build-push-local-k8s-images.sh` -> `deploy/local-k8s/build-push-images.sh`
- Move: `scripts/deploy/create-local-k8s-secrets.sh` -> `deploy/local-k8s/create-secrets.sh`
- Move: `scripts/deploy/install-opensandbox-local-k8s.sh` -> `deploy/local-k8s/install-opensandbox.sh`
- Move: `scripts/deploy/apply-local-k8s.sh` -> `deploy/local-k8s/apply.sh`
- Move: `scripts/deploy/smoke-local-k8s.sh` -> `deploy/local-k8s/smoke.sh`
- Move: `examples/smoke-opensandbox.sh` -> `deploy/local-k8s/smoke-opensandbox.sh`
- Move: `deploy/k8s/local-prod/*` -> `deploy/local-k8s/k8s/*`

- [ ] **Step 1: 移动文件与 manifest**

Use `mv`, preserving executable bits.

- [ ] **Step 2: 修改 local-k8s 脚本**

Scripts source `deploy/local-k8s/.env.control-plane` and `.env.agent-dialog` through local `with-env.sh`, and refer to `deploy/local-k8s/k8s`.

- [ ] **Step 3: 保持 Dockerfile 路径**

Dockerfile remains under `deploy/`; only script references change.

### Task 4: Env example 注释补齐

**Files:**
- Modify: `.env.control-plane.example`
- Modify: `.env.agent-dialog.example`
- Modify: `.env.web.example`

- [ ] **Step 1: 为每组变量添加部署形态注释**

Add Chinese comments for `local-fake`、`local-k8s`、OpenSandbox 注入和 secret 边界。

- [ ] **Step 2: 不提交真实 `.env.*`**

Actual env files remain ignored by `.gitignore`; only example files are tracked.

### Task 5: 文档引用更新

**Files:**
- Modify: `README.md`
- Modify: `docs/runbooks/*.md`
- Modify: `docs/INDEX.md`
- Modify: `docs/MODULES.md`
- Modify: `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`

- [ ] **Step 1: 当前入口文档改用新路径**

Replace `scripts/dev/*` with `deploy/local-fake/*`, `scripts/deploy/*` with `deploy/local-k8s/*`, and `examples/*` with the matching deploy script path.

- [ ] **Step 2: Dockerfile 更新 helper 脚本 copy 路径**

Use `deploy/local-fake/fix-node-pty-permissions.sh` as source.

### Task 6: 验证

**Files:**
- Verify: `deploy/local-fake/*.sh`
- Verify: `deploy/local-k8s/*.sh`
- Verify: `deploy/local-k8s/k8s`

- [ ] **Step 1: Bash 语法检查**

```bash
bash -n deploy/local-fake/*.sh deploy/local-k8s/*.sh
```

- [ ] **Step 2: Env 加载检查**

```bash
deploy/local-fake/with-env.sh control-plane bash -lc 'test "$VIBE_WORK_SANDBOX_MODE" = fakeSandbox'
deploy/local-k8s/with-env.sh control-plane bash -lc 'test -n "$VIBE_WORK_SANDBOX_MODE"'
```

- [ ] **Step 3: Kustomize 检查**

```bash
kubectl kustomize deploy/local-k8s/k8s >/tmp/vibe-work-kustomize.yaml
```

- [ ] **Step 4: 残留引用检查**

```bash
rg -n "scripts/|examples/|deploy/k8s/local-prod" README.md docs/runbooks docs/INDEX.md docs/MODULES.md deploy
```

Expected: 当前入口文档不再出现旧路径；历史 specs/plans/handover 可保留旧路径作为历史记录。

