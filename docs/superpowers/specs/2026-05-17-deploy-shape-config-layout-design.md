# 部署形态配置目录收敛设计

日期：2026-05-17  
状态：已确认，待实施  
关联模块：`deploy`、`README.md`、`docs/runbooks`

## 1. 背景

当前项目同时支持 fake 本地调试、本地 K8s/OpenSandbox 正式化部署，以及后续可能扩展的 server/preprod 部署形态。根目录 `.env.<service>`、顶层 `scripts/` 和顶层 `examples/` 已经开始混合不同形态的配置、启动脚本和 smoke 脚本，后续维护时很容易出现“拿 fake 配置跑 K8s”或“部署脚本误读根目录 env”的问题。

本次改造把真实运行配置按部署形态收敛到 `deploy/` 下，同时保留根目录唯一 `.env.*.example` 作为全量配置字典。

## 2. 目标

1. 根目录只保留 `.env.control-plane.example`、`.env.agent-dialog.example`、`.env.web.example`，并补齐注释。
2. 实际 `.env.<service>` 文件移动到部署形态目录，例如 `deploy/local-fake/.env.control-plane` 和 `deploy/local-k8s/.env.control-plane`。
3. fake 本地启动、环境检查和 smoke 脚本放入 `deploy/local-fake/`。
4. 本地 K8s 构建、Secret、OpenSandbox 安装、应用和 smoke 脚本放入 `deploy/local-k8s/`。
5. 顶层 `examples/` 和 `scripts/` 不再作为当前入口目录存在；文档统一引用新的部署形态路径。
6. 每个部署形态的 `with-env.sh` 默认读取同目录 `.env.<service>`，避免不同形态相互污染。

## 3. 非目标

1. 不改变 control-plane、agent-dialog、Web 的业务代码。
2. 不调整 K8s manifest 的资源语义，只迁移目录和脚本入口。
3. 不把用户本机真实 secret 写入仓库；`.env.*` 仍由 `.gitignore` 忽略。
4. 不重写历史 spec/plan/handover 中的全部旧路径，只更新 README、当前 runbook、模块索引和当前可执行文档。

## 4. 目标目录

```text
deploy/
  local-fake/
    .env.control-plane
    .env.agent-dialog
    .env.web
    with-env.sh
    check-env.sh
    start-agent-dialog.sh
    start-control-plane.sh
    start-web.sh
    fix-node-pty-permissions.sh
    smoke-session-runtime.sh
    smoke-workbench-runtime.sh
  local-k8s/
    .env.control-plane
    .env.agent-dialog
    with-env.sh
    build-push-images.sh
    create-secrets.sh
    install-opensandbox.sh
    apply.sh
    smoke.sh
    k8s/
      namespace.yaml
      postgres.yaml
      control-plane-configmap.yaml
      control-plane.yaml
      web.yaml
      opensandbox-values.yaml
      kustomization.yaml
  opensandbox/
  web/
  control-plane.Dockerfile
  web.Dockerfile
```

`deploy/local-k8s/k8s/` 替代原 `deploy/k8s/local-prod/`。`local-prod` 名称容易和真正生产混淆，新名称直接表达“本机 Kubernetes 部署形态”。

## 5. Env 约定

根目录 `.env.*.example` 是全量配置字典，不再代表某个部署目录。注释需要写清楚：

- `local-fake`：本机三服务调试需要的值。
- `local-k8s`：镜像构建、K8s Secret、OpenSandbox 和 OSS 需要的值。
- `OpenSandbox 注入`：准生产或真实 sandbox 下由 control-plane 注入给 agent-dialog 的值。
- `secret`：必须复制到实际 `.env.*` 或 K8s Secret，不得提交真实值。

实际运行时：

- `deploy/local-fake/with-env.sh control-plane ...` 读取 `deploy/local-fake/.env.control-plane`。
- `deploy/local-fake/with-env.sh agent-dialog ...` 读取 `deploy/local-fake/.env.agent-dialog`。
- `deploy/local-k8s/with-env.sh control-plane ...` 读取 `deploy/local-k8s/.env.control-plane`。
- `deploy/local-k8s` 不再维护 `.env.agent-dialog` / `.env.web`；agent-dialog 运行时 env 由 control-plane 创建 sandbox 时注入，Web 由 K8s manifest 和 NGINX 同源代理管理。

## 6. 验证

第一轮验证只覆盖迁移正确性：

1. `bash -n deploy/local-fake/*.sh deploy/local-k8s/*.sh`
2. `deploy/local-fake/with-env.sh control-plane env` 能读取 fake 目录配置，并保留外部显式覆盖优先级。
3. `deploy/local-k8s/with-env.sh control-plane env` 能读取 K8s 目录配置。
4. `kubectl kustomize deploy/local-k8s/k8s` 能渲染 manifest。
5. `rg -n "scripts/|examples/|deploy/k8s/local-prod|\\.env\\.control-plane"` 不再在当前入口文档中留下错误引用。
