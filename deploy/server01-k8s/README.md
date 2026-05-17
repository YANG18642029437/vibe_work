# server01-k8s 部署配置

本目录用于把 `vibe_work` 部署到 `server01` 的 Kubernetes `test` namespace。

## 目标环境

- 服务器：`server01`
- 公网入口：`http://61.184.12.127:30086/`
- Kubernetes namespace：`test`
- 镜像仓库：`61.184.12.127:30500/vibe-work/*:server01-k8s`
- StorageClass：`openebs-hostpath`
- PostgreSQL：复用 `middleware/postgres`
- OpenSandbox：复用 `test/opensandbox-server`
- LLM gateway：复用 `test/cliproxyapi`

## 配置文件

实际 `.env.*` 文件放在本目录，已由 `.gitignore` 忽略，不提交：

```text
deploy/server01-k8s/.env.control-plane
deploy/server01-k8s/.env.agent-dialog
deploy/server01-k8s/.env.web
```

根目录 `.env.*.example` 只作为配置字典，不包含真实密钥。

## 部署命令

```bash
./deploy/server01-k8s/build-push-images.sh
./deploy/server01-k8s/create-secrets.sh
./deploy/server01-k8s/apply.sh
./deploy/server01-k8s/smoke.sh
```

`create-secrets.sh` 会把数据库密码、OpenSandbox API key、LLM gateway key、OSS key 和 agent-dialog token 写入 `test/vibe-work-control-plane-secret`。

## 说明

- 本目录不创建 PostgreSQL，数据库使用 `postgres.middleware.svc.cluster.local:5432/vibe_work`。
- 本目录不安装 OpenSandbox，默认 `test/opensandbox-server` 已存在。
- server01 当前 registry 是无鉴权 HTTP registry，所以默认不创建 `imagePullSecret`，也不在 Deployment 中引用它。
- Web 使用 `ConfigMap/test/vibe-work-web-nginx` 覆盖 NGINX 配置，将 `/api/` 反代到 `vibe-work-control-plane`，将 `/opensandbox/` 反代到 `opensandbox-server`。
