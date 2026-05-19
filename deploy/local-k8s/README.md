# local-k8s GitOps 辅助脚本

本目录只保留本地平台准备和验收脚本。应用镜像构建与发布由 Dagger 负责，应用资源同步由 Argo CD 负责，GitOps 文件位于 `deploy/gitops/local-k8s/k8s`。

首次初始化顺序：

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
dagger call publish-agent-dialog-base-images --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --registry-username="${ACR_USERNAME}" --registry-password=env://ACR_PASSWORD
IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s --source=. --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --registry-username="${ACR_USERNAME}" --registry-password=env://ACR_PASSWORD --services=all
ACR_REGISTRY="${ACR_REGISTRY}" ACR_NAMESPACE="${ACR_NAMESPACE}" IMAGE_TAG="${IMAGE_TAG}" SERVICES=all ./deploy/local-k8s/promote-images.sh
git add deploy/gitops/local-k8s
git commit -m "chore: promote local k8s ${IMAGE_TAG}"
git push
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

`publish-agent-dialog-base-images` 只在首次初始化、OpenSandbox base 升级或 agent-dialog 工具链依赖变化时执行。若 `opensandbox-code-interpreter:v1.0.2` 已经在自有 ACR 中存在，只需要重试或更新 toolchain 层，可单独执行：

```bash
dagger call publish-agent-dialog-toolchain-image --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --registry-username="${ACR_USERNAME}" --registry-password=env://ACR_PASSWORD
```

只发布 `agent-dialog`：

```bash
IMAGE_TAG="local-k8s-$(git rev-parse --short=7 HEAD)"
dagger call publish-local-k-8-s --source=. --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --registry-username="${ACR_USERNAME}" --registry-password=env://ACR_PASSWORD --services=agent-dialog
ACR_REGISTRY="${ACR_REGISTRY}" ACR_NAMESPACE="${ACR_NAMESPACE}" IMAGE_TAG="${IMAGE_TAG}" SERVICES=agent-dialog ./deploy/local-k8s/promote-images.sh
git add deploy/gitops/local-k8s
git commit -m "chore: promote local k8s agent-dialog ${IMAGE_TAG}"
git push
./deploy/local-k8s/smoke.sh
```

真实密钥只写入本地 `.env.*`，由 `create-secrets.sh` 注入当前 Kubernetes 集群，不提交到 Git。
