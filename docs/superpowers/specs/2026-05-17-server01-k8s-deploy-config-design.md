# server01-k8s 部署配置设计

日期：2026-05-17
状态：已实施
关联模块：`deploy/server01-k8s`、`deploy/opensandbox`、`docs/runbooks`

## 目标

为 `server01` 的 Kubernetes `test` namespace 创建独立部署形态配置，使它与 `local-fake`、`local-k8s` 分离，并复用 server01 已有的 OpenSandbox、CLIProxyAPI、registry 和 middleware PostgreSQL。

## 环境事实

- 服务器：`server01`
- 公网 IP：`61.184.12.127`
- Kubernetes namespace：`test`
- Web 入口：`http://61.184.12.127:30086/`
- 镜像仓库：`61.184.12.127:30500/vibe-work/*`
- PostgreSQL：`postgres.middleware.svc.cluster.local:5432/vibe_work`
- OpenSandbox：`opensandbox-server.test.svc.cluster.local`
- CLIProxyAPI：`cliproxyapi.test.svc.cluster.local:8317`
- StorageClass：`openebs-hostpath`

## 设计

新增 `deploy/server01-k8s/`，保留与其他部署形态一致的脚本入口：

- `.env.control-plane`、`.env.agent-dialog`、`.env.web`：真实本地运行配置，继续由 `.gitignore` 忽略。
- `build-push-images.sh`：构建并推送 `server01-k8s` tag。
- `create-secrets.sh`：把数据库密码、OpenSandbox API key、LLM gateway key、OSS key 和 agent-dialog token 写入 Kubernetes Secret。
- `apply.sh`：应用 server01 专用 manifest。
- `smoke.sh`：检查 Deployment Ready、control-plane health 和 Web NodePort。
- `k8s/`：server01 专用 manifests。

server01 不创建 Postgres，不安装 OpenSandbox，不创建 imagePullSecret，原因是这些能力已由目标环境提供。Web 使用专用 NGINX ConfigMap，把 `/api/` 代理到 `vibe-work-control-plane`，把 `/opensandbox/` 代理到 `opensandbox-server`。

## 安全边界

真实密钥只写入 `deploy/server01-k8s/.env.*` 和 Kubernetes Secret，不写入 manifest、README 或根目录 example。
