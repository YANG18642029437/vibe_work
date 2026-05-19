# 本地 K8s + 阿里云部署 Runbook

## 目标

把 `vibe_work` 以接近正式环境的方式部署到本机 `docker-desktop` Kubernetes：应用镜像从阿里云 ACR 拉取，Skill Center 制品写入阿里云 OSS，OpenSandbox all-in-one 与应用服务运行在 `vibe-work` namespace。

## 前置条件

```bash
kubectl config current-context
kubectl get namespace vibe-work
dagger version
helm version
git status --short
```

预期 Kubernetes context 为 `docker-desktop`，`vibe-work` namespace 可创建或已存在，Dagger、Helm、Git 可用。

## 本机 env

敏感值只写入被 `.gitignore` 忽略的 `deploy/local-k8s/.env.control-plane`。部署脚本会读取：

```text
ACR_REGISTRY
ACR_NAMESPACE
ACR_USERNAME
ACR_PASSWORD
CONTROL_PLANE_DB_PASSWORD
OPEN_SANDBOX_API_KEY
VIBE_WORK_LLM_GATEWAY_API_KEY
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET
```

`OPEN_SANDBOX_API_KEY` 必须为非空。OpenSandbox server 会从 Kubernetes Secret 注入 `OPENSANDBOX_SERVER_API_KEY`，control-plane 使用同一个 Secret 访问 OpenSandbox。

## 部署步骤

Argo CD 默认监听远端 `dev` 分支。功能分支上的 GitOps 变更不会自动部署；需要部署时，把功能分支合并到 `dev` 并 push。

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
dagger call publish-agent-dialog-base-images \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD
IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s \
  --source=. \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --tag="${IMAGE_TAG}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD \
  --services=all
ACR_REGISTRY="${ACR_REGISTRY}" \
ACR_NAMESPACE="${ACR_NAMESPACE}" \
IMAGE_TAG="${IMAGE_TAG}" \
SERVICES=all \
./deploy/local-k8s/promote-images.sh
git add deploy/gitops/local-k8s
git commit -m "chore: promote local k8s ${IMAGE_TAG}"
DEPLOY_BRANCH="$(git branch --show-current)"
git checkout dev
git merge --ff-only "${DEPLOY_BRANCH}"
git push origin dev
git checkout "${DEPLOY_BRANCH}"
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

private repo 场景下，`bootstrap-argocd.sh` 会把 `git@github.com:owner/repo.git` 转为 `ssh://git@ssh.github.com:443/owner/repo.git`，并用本机私钥创建 `argocd/vibe-work-repo` repository Secret。默认私钥路径是 `~/.ssh/id_ed25519_github`；如果使用其他 key，执行前设置 `VIBE_WORK_ARGOCD_SSH_PRIVATE_KEY_FILE=/path/to/key`。该 Secret 只存在于本地 Kubernetes 集群，不提交到 Git。

`publish-agent-dialog-base-images` 是低频步骤，会发布自有 ACR 里的 OpenSandbox base mirror 和 `agent-dialog-toolchain:agent-dialog-toolchain-v1`。如果 base mirror 已存在，只需要重跑 toolchain 层，使用：

```bash
dagger call publish-agent-dialog-toolchain-image \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --registry-username="${ACR_USERNAME}" \
  --registry-password=env://ACR_PASSWORD
```

`deploy/local-k8s/install-opensandbox.sh` 会临时 clone `alibaba/OpenSandbox` 并安装 all-in-one Helm chart。当前本地 values 来自 `deploy/gitops/local-k8s/k8s/opensandbox-values.yaml`，会把 OpenSandbox controller、server 和 sandbox dataplane 放在 `vibe-work` namespace；浏览器入口由 `web` nginx 同源反代到 `opensandbox-server`，不单独启用 `opensandbox-ingress-gateway`。

只发布 `agent-dialog` 时，不需要重建或重发 `control-plane` / `web`：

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
ACR_REGISTRY="${ACR_REGISTRY}" \
ACR_NAMESPACE="${ACR_NAMESPACE}" \
IMAGE_TAG="${IMAGE_TAG}" \
SERVICES=agent-dialog \
./deploy/local-k8s/promote-images.sh
git add deploy/gitops/local-k8s
git commit -m "chore: promote local k8s agent-dialog ${IMAGE_TAG}"
DEPLOY_BRANCH="$(git branch --show-current)"
git checkout dev
git merge --ff-only "${DEPLOY_BRANCH}"
git push origin dev
git checkout "${DEPLOY_BRANCH}"
./deploy/local-k8s/smoke.sh
```

## 打开 Web

```bash
kubectl -n vibe-work port-forward svc/web 5173:80
```

浏览器打开 `http://127.0.0.1:5173/`。

## Control-Plane Health

```bash
kubectl -n vibe-work port-forward svc/control-plane 8080:8080
curl -fsS http://127.0.0.1:8080/healthz
```

## 常用检查

```bash
kubectl -n vibe-work get pods,svc
kubectl -n vibe-work get secret vibe-work-image-pull
kubectl -n vibe-work get secret vibe-work-control-plane-secret
```

OpenSandbox server Service 暴露的是集群内 `80` 端口，control-plane 配置为：

```text
OPEN_SANDBOX_BASE_URL=http://opensandbox-server.vibe-work.svc.cluster.local
OPEN_SANDBOX_USE_SERVER_PROXY=true
OPEN_SANDBOX_PUBLIC_ENDPOINT_BASE_URL=/opensandbox
```

本地 K8s 使用 OpenSandbox server proxy endpoint shape，并由 web nginx 同源代理 `/opensandbox/sandboxes/...` 到 `opensandbox-server.vibe-work.svc.cluster.local`。这和 server01 的部署形态一致：对外只暴露 `web`，OpenSandbox server 保持 `ClusterIP`。

Run Profile 预览不要把 sandbox 内部的 `127.0.0.1:<port>` 直接暴露给浏览器。Web 会根据 `agentDialogPublicBaseUrl=/opensandbox/sandboxes/<sandboxId>/proxy/8787` 把预览地址改写为 `http://vw-<sandboxId>-p<port>.localhost:31080/`，再由 web nginx 按 Host 转发到 `/sandboxes/<sandboxId>/proxy/<port>`。这样 Vite 一类 dev server 生成的 `/@vite/client`、`/@react-refresh` 等根路径资源也会继续落到同一个 sandbox 端口。

## 排查

查看应用日志：

```bash
kubectl -n vibe-work logs deploy/control-plane
kubectl -n vibe-work logs deploy/web
kubectl -n vibe-work logs statefulset/postgres
kubectl -n vibe-work exec deploy/web -- nginx -T
```

查看 OpenSandbox 资源：

```bash
kubectl -n vibe-work logs deploy/opensandbox-server
kubectl -n vibe-work logs deploy/opensandbox-controller-manager
```

如果 `opensandbox-server` 日志提示 `server.api_key is empty in non-interactive mode`，说明 `deploy/local-k8s/.env.control-plane` 中 `OPEN_SANDBOX_API_KEY` 为空，补齐后重新执行：

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
./deploy/local-k8s/bootstrap-argocd.sh
```

如果浏览器端无法连接 agent-dialog，优先检查 `deploy/web/nginx.conf` 是否包含 `/opensandbox/` 反代、`OPEN_SANDBOX_PUBLIC_ENDPOINT_BASE_URL` 是否为 `/opensandbox`，以及 `opensandbox-server` 容器内 `/etc/opensandbox/config.toml` 的 `[ingress] mode` 是否为 `direct`。如果 Helm values 已更新但运行中 Pod 仍是旧配置，执行：

```bash
kubectl -n vibe-work rollout restart deploy/opensandbox-server
```
