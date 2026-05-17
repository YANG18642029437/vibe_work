# 本地 K8s + 阿里云部署 Runbook

## 目标

把 `vibe_work` 以接近正式环境的方式部署到本机 `docker-desktop` Kubernetes：应用镜像从阿里云 ACR 拉取，Skill Center 制品写入阿里云 OSS，OpenSandbox all-in-one 与应用服务运行在 `vibe-work` namespace。

## 前置条件

```bash
kubectl config current-context
kubectl get namespace vibe-work
docker info
helm version
```

预期 Kubernetes context 为 `docker-desktop`，`vibe-work` namespace 可创建或已存在，Docker 与 Helm 可用。

## 本机 env

敏感值只写入被 `.gitignore` 忽略的 `.env.control-plane` 和 `.env.agent-dialog`。部署脚本会读取：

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

```bash
./scripts/deploy/build-push-local-k8s-images.sh
./scripts/deploy/create-local-k8s-secrets.sh
./scripts/deploy/install-opensandbox-local-k8s.sh
./scripts/deploy/apply-local-k8s.sh
./scripts/deploy/smoke-local-k8s.sh
```

`install-opensandbox-local-k8s.sh` 会临时 clone `alibaba/OpenSandbox` 并安装 all-in-one Helm chart。当前本地 values 会把 OpenSandbox controller、server、ingress gateway 和 sandbox dataplane 都放在 `vibe-work` namespace。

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
OPEN_SANDBOX_PUBLIC_ENDPOINT_BASE_URL=same-origin
```

本地 K8s 使用 OpenSandbox server proxy endpoint shape，并由 web nginx 同源代理 `/sandboxes/...` 到 `opensandbox-ingress-gateway`。nginx 会从路径派生 `OpenSandbox-Ingress-To` header，这样浏览器无需直接访问集群内域名，也不需要接触 OpenSandbox API key。

## 排查

查看应用日志：

```bash
kubectl -n vibe-work logs deploy/control-plane
kubectl -n vibe-work logs deploy/web
kubectl -n vibe-work logs statefulset/postgres
```

查看 OpenSandbox 资源：

```bash
kubectl -n vibe-work logs deploy/opensandbox-server
kubectl -n vibe-work logs deploy/opensandbox-controller-manager
kubectl -n vibe-work logs deploy/opensandbox-ingress-gateway
```

如果 `opensandbox-server` 日志提示 `server.api_key is empty in non-interactive mode`，说明 `.env.control-plane` 中 `OPEN_SANDBOX_API_KEY` 为空，补齐后重新执行：

```bash
./scripts/deploy/create-local-k8s-secrets.sh
./scripts/deploy/install-opensandbox-local-k8s.sh
./scripts/deploy/apply-local-k8s.sh
```

如果 `opensandbox-ingress-gateway` 因 `Insufficient memory` 处于 Pending，检查 `deploy/k8s/local-prod/opensandbox-values.yaml` 中 gateway 资源是否仍是本地收敛值。
