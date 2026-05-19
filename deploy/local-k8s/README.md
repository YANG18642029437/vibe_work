# local-k8s GitOps 辅助脚本

本目录只保留本地平台准备和验收脚本。应用镜像构建与发布由 Dagger 负责，应用资源同步由 Argo CD 负责，GitOps 文件位于 `deploy/gitops/local-k8s/k8s`。

Argo CD 默认监听远端 `dev` 分支。日常开发可以继续在功能分支上提交；需要部署到本地 K8s 时，把功能分支合并到 `dev` 并 push，Argo CD 才会同步新的 GitOps 状态。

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
DEPLOY_BRANCH="$(git branch --show-current)"
git checkout dev
git merge --ff-only "${DEPLOY_BRANCH}"
git push origin dev
git checkout "${DEPLOY_BRANCH}"
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

如果 Git remote 是 `git@github.com:...`，`bootstrap-argocd.sh` 会为 Argo CD 改用 `ssh://git@ssh.github.com:443/...`，避开本地容器访问 GitHub 22 端口不稳定的问题。private repo 凭证通过 Kubernetes Secret `argocd/vibe-work-repo` 注入，默认读取 `~/.ssh/id_ed25519_github`，也可以用 `VIBE_WORK_ARGOCD_SSH_PRIVATE_KEY_FILE` 指向其他本机私钥；私钥不会写入 Git。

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
DEPLOY_BRANCH="$(git branch --show-current)"
git checkout dev
git merge --ff-only "${DEPLOY_BRANCH}"
git push origin dev
git checkout "${DEPLOY_BRANCH}"
./deploy/local-k8s/smoke.sh
```

真实密钥只写入本地 `deploy/local-k8s/.env.control-plane`，由 `create-secrets.sh` 注入当前 Kubernetes 集群，不提交到 Git。`agent-dialog` 运行时配置由 control-plane 创建 sandbox 时注入，local-k8s 不再维护 `.env.agent-dialog` 或 `.env.web`。
