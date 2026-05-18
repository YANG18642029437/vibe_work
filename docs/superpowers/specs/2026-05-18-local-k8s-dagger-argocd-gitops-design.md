# Local K8s Dagger + Argo CD GitOps 设计

日期：2026-05-18
状态：已确认
关联模块：`dagger`、`deploy/local-k8s`、`deploy/gitops/local-k8s`

## 目标

把本地 Kubernetes 部署从“Dockerfile + 本机脚本直接 `kubectl apply`”重构为“Dagger 原生镜像构建发布 + 同仓库 GitOps 配置 + Argo CD 自动同步”。第一阶段只替换 `local-k8s` 部署入口，不迁移 `server01-k8s` 和 `deploy/zadig`。

目标链路：

```text
Dagger pipeline
  -> test
  -> build/publish control-plane、web、agent-dialog images
  -> 更新 deploy/gitops/local-k8s 中的 Kustomize images
  -> 提交 GitOps 变更到当前仓库

Argo CD Application
  -> 监听 deploy/gitops/local-k8s/k8s
  -> sync 到 docker-desktop / namespace vibe-work
```

## 非目标

- 不调整 control-plane、agent-dialog、Web 的业务行为。
- 不替换 server01/Zadig 部署链路；server01 后续可复用本次形成的 Dagger 和 GitOps 模式单独迁移。
- 不在第一阶段引入 Argo CD Image Updater、SOPS 或 External Secrets。
- 不让 Dagger 直接执行 `kubectl apply`、`argocd app sync` 或修改集群业务资源。
- 不把真实密钥、registry 密码、OpenSandbox token、OSS key 写入 Git。
- 不继续维护 Dockerfile 作为镜像构建定义；Dagger module 是第一阶段完成后的唯一镜像构建入口。

## 设计取舍

本项目当前处于本地实验和单仓库快速迭代阶段，`apps/`、K8s manifest 和 runbook 都在同一个仓库内。第一阶段采用同仓库 GitOps，而不是拆独立 deploy repo。

这样做的收益：

- 能直接复用当前 `deploy/local-k8s/k8s` manifest，迁移成本低。
- 代码变更、镜像构建和部署期望状态可在同一个 commit/PR 中审查。
- Dagger 可以在本地和后续 CI 环境复用同一套 pipeline，并用 TypeScript 代码统一表达测试、构建、发布、GitOps 推进。
- Argo CD 只负责从 Git 同步期望状态，避免 CI/CD pipeline 持有集群发布控制权。

后续如果出现多环境 promotion、多人权限隔离、生产审计或平台模板复用需求，再拆独立 GitOps 仓库。

本次参考 `/Users/yangyongxiang/Desktop/code/github/dagger-argo-demo-app` 和 `/Users/yangyongxiang/Desktop/code/github/dagger-argo-gitops` 的最小闭环，但不照搬双仓库结构。可吸收的模式包括：Dagger module 放仓库根目录、Argo CD Application 使用 `CreateNamespace=true`、GitOps 镜像版本通过 Kustomize `images` 字段推进，以及更新镜像时优先使用 `kustomize edit set image` 这类结构化工具。

## 目录布局

新增 Dagger 模块放在仓库根目录，原因是 pipeline 横跨三个服务、运行辅助脚本和部署目录：

```text
dagger.json
dagger/
  package.json
  tsconfig.json
  src/
    index.ts
```

本地 K8s 部署目录拆成“本地辅助脚本”和“GitOps 期望状态”：

```text
deploy/
  local-k8s/
    .env.control-plane
    .env.agent-dialog
    .env.web
    with-env.sh
    install-sealed-secrets.sh
    seal-secrets.sh
    install-opensandbox.sh
    bootstrap-argocd.sh
    smoke.sh
    README.md

  gitops/
    local-k8s/
      application.yaml
      k8s/
        namespace.yaml
        sealed-secrets.yaml
        postgres.yaml
        control-plane-configmap.yaml
        control-plane.yaml
        web.yaml
        kustomization.yaml
```

`deploy/local-k8s/apply.sh` 不再作为日常部署入口。实施时可删除，或改为只提示使用 Argo CD，避免绕过 GitOps。

以下 Dockerfile 在迁移完成后不再作为构建入口，可删除或保留一小段迁移说明后删除：

```text
deploy/control-plane.Dockerfile
deploy/web.Dockerfile
deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile
```

## Dagger 职责

Dagger 第一阶段使用 TypeScript SDK，实现以下函数：

- `test`：运行本地发布前最小验证，覆盖 control-plane Maven test、agent-dialog test，以及 web 的 typecheck/test/build。
- `build-control-plane-image`：使用 Maven build container 编译 `control-plane-app`，再产出 JRE runtime container。
- `build-web-image`：使用 Node build container 编译 `apps/web`，再产出 NGINX runtime container。
- `build-agent-dialog-image`：基于 OpenSandbox `code-interpreter` base image 组装 agent-dialog runtime container。
- `publish-local-k8s`：调用三个 Dagger build function 并推送三类镜像。
- `promote-local-k8s`：更新 `deploy/gitops/local-k8s/k8s/kustomization.yaml` 的 Kustomize `images`，以及 control-plane ConfigMap 中的 `AGENT_DIALOG_IMAGE`，可选择创建 Git commit。
- `release-local-k8s`：组合 `test -> publish-local-k8s -> promote-local-k8s`，作为日常本地 K8s 发布入口。

命令形态示例：

```bash
dagger call test
dagger call publish-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}"
dagger call promote-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --commit=false
dagger call release-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --commit=true
```

Dagger 读取 registry、namespace、账号和密码时只使用参数或环境变量。密码通过 Dagger secret 注入，不进入日志或 Git。

### 镜像构建定义

`control-plane` 镜像由 Dagger 直接表达当前 Dockerfile 语义：

- build base：`public.ecr.aws/docker/library/maven:3.9.9-eclipse-temurin-21`
- runtime base：`public.ecr.aws/docker/library/eclipse-temurin:21-jre`
- build command：`mvn -f apps/control-plane/pom.xml -pl control-plane-app -am package -DskipTests`
- runtime entrypoint：`java -jar /app/control-plane-app.jar`
- exposed port：`8080`

`web` 镜像由 Dagger 直接表达当前 Dockerfile 语义：

- build base：`public.ecr.aws/docker/library/node:24-alpine`
- runtime base：`public.ecr.aws/docker/library/nginx:1.27-alpine`
- install：`pnpm@10.33.0`
- build env：`VITE_CONTROL_PLANE_BASE_URL=/api`
- build command：`pnpm --dir apps/web build`
- runtime files：`apps/web/dist` 和 `deploy/web/nginx.conf`
- exposed port：`80`

`agent-dialog` 镜像由 Dagger 直接表达当前 Dockerfile 语义：

- base：`sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2`
- install：`pnpm@10.33.0`、`node-gyp@11.4.2`、`@openai/codex@0.128.0`
- build command：`pnpm build`
- runtime files：`apps/agent-dialog`、`deploy/opensandbox/start-agent-dialog-code-interpreter.sh`、`deploy/local-fake/fix-node-pty-permissions.sh`
- entrypoint：`/usr/local/bin/start-agent-dialog-code-interpreter.sh`
- exposed ports：`8080`、`8787`

`agent-dialog` 继续依赖 OpenSandbox 官方 `code-interpreter` base image。该依赖属于运行时基础镜像，不再通过 Dockerfile 维护。

## 镜像版本推进

第一阶段使用显式 tag：

```text
local-k8s-${GIT_SHORT_SHA}
```

Dagger 构建并推送：

- `control-plane:local-k8s-${GIT_SHORT_SHA}`
- `web:local-k8s-${GIT_SHORT_SHA}`
- `agent-dialog:local-k8s-${GIT_SHORT_SHA}`

然后更新 GitOps 期望状态：

- `deploy/gitops/local-k8s/k8s/kustomization.yaml` 中的 control-plane image override。
- `deploy/gitops/local-k8s/k8s/kustomization.yaml` 中的 web image override。
- `deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml` 中的 `AGENT_DIALOG_IMAGE`。

`control-plane.yaml` 和 `web.yaml` 中的 image 可以保留为稳定逻辑名，例如 `vibe-work-control-plane:local`、`vibe-work-web:local`。实际 registry 和 tag 由 Kustomize `images` 字段覆盖，便于 Dagger 使用 `kustomize edit set image` 进行结构化更新。

不使用固定 `local-k8s` tag 作为第一阶段发布版本，因为固定 tag 对 Argo CD diff、Kubernetes rollout 排查和 Git 回滚都不够清晰。

## Argo CD 接入

本项目不把 Argo CD 当成业务应用资源长期托管。`deploy/local-k8s/bootstrap-argocd.sh` 只用于本地实验环境一次性准备：

1. 检查当前 `kubectl` context 是 `docker-desktop`。
2. 检查或安装 Argo CD 到 `argocd` namespace。
3. 应用 `deploy/gitops/local-k8s/application.yaml`。
4. 输出 Argo CD UI 访问、应用状态和本地 smoke 命令。

`deploy/gitops/local-k8s/application.yaml` 指向当前仓库的 Git remote 和 GitOps 路径：

```text
repoURL: ${VIBE_WORK_GIT_REMOTE_URL}
targetRevision: ${VIBE_WORK_GIT_TARGET_REVISION}
path: deploy/gitops/local-k8s/k8s
destination:
  namespace: vibe-work
  server: https://kubernetes.default.svc
syncPolicy:
  automated:
    prune: true
    selfHeal: true
  syncOptions:
    - CreateNamespace=true
```

如果当前仓库没有 Argo CD 可访问的 Git remote，bootstrap 脚本必须明确失败并提示补充 remote，不做本地文件系统同步或隐式 workaround。

## Secret 边界

第一阶段采用 Sealed Secrets，把加密后的 Secret 声明纳入同仓库 GitOps。真实密钥仍只保存在本地 `.env.*` 或本地安全配置中，用于生成 `SealedSecret`，不得提交明文 `Secret`。

- `deploy/local-k8s/.env.control-plane`
- `deploy/local-k8s/.env.agent-dialog`
- `deploy/local-k8s/.env.web`
- `deploy/local-k8s/install-sealed-secrets.sh`
- `deploy/local-k8s/seal-secrets.sh`
- `deploy/gitops/local-k8s/k8s/sealed-secrets.yaml`

`install-sealed-secrets.sh` 负责在本地 `docker-desktop` 集群安装或检查 Sealed Secrets controller。该 controller 属于本地平台依赖，必须先于 Argo CD Application 同步就绪。

`seal-secrets.sh` 负责读取本地 `.env.*`，生成临时明文 `Secret` YAML，通过 `kubeseal` 转换为 `SealedSecret`，写入 `deploy/gitops/local-k8s/k8s/sealed-secrets.yaml`。脚本必须使用临时文件并在退出时清理，不在仓库中落盘明文 Secret。

GitOps 目录允许提交以下加密资源：

- `SealedSecret/vibe-work-control-plane-secret`
- `SealedSecret/vibe-work-image-pull`

`control-plane` 和 `web` Deployment 仍引用解密后生成的 Kubernetes Secret 名称，不直接感知 Sealed Secrets。Argo CD 只同步 `SealedSecret`；解密和创建普通 `Secret` 由 Sealed Secrets controller 完成。

Sealed Secrets 的加密结果与目标集群 controller key 绑定。本地 `docker-desktop` 集群重建或 Sealed Secrets controller key 丢失时，需要用本地 `.env.*` 重新运行 `seal-secrets.sh` 并提交新的 `sealed-secrets.yaml`。

后续如果需要跨集群、多环境和密钥轮转平台化，可再升级到 SOPS + KMS 或 External Secrets Operator；第一阶段优先选择 Sealed Secrets，减少 Argo CD 插件和外部 Secret Manager 依赖。

## 错误处理

- Dagger 缺少 registry、namespace 或 registry secret 时直接失败，并输出缺失变量名。
- Dagger build function 必须显式排除 `node_modules`、`.git`、`target`、`dagger/sdk` 等不应进入构建上下文的目录。
- Dagger 构建成功但 GitOps 更新失败时，不提交半成品；用户可以重新运行 `promote-local-k8s`。
- `promote-local-k8s` 如果发现 `kustomize` 不可用，必须直接失败；不得退化为脆弱的纯字符串替换。
- `seal-secrets.sh` 如果发现 `kubeseal` 不可用、Sealed Secrets controller 不存在或目标 namespace 不匹配，必须直接失败。
- `seal-secrets.sh` 生成明文临时 Secret YAML 时必须使用 `mktemp` 和 `trap` 清理；脚本输出不得打印真实 secret value。
- `bootstrap-argocd.sh` 检测到非 `docker-desktop` context 时默认失败，除非用户显式传入覆盖变量。
- `application.yaml` 的 repo/branch/path 不可用时，Argo CD 应显示 OutOfSync 或 Sync failed；runbook 需要提示优先检查 Git remote、目标分支和路径。
- Argo CD sync 后如果 Deployment 因 Secret 不存在而无法启动，优先检查 Sealed Secrets controller 是否 Ready、`sealed-secrets.yaml` 是否针对当前 controller key 生成、目标 namespace 是否为 `vibe-work`。
- smoke 失败时不回滚 Git；回滚通过 Git revert 或重新 promote 上一个 tag 完成。

## 验证

实施完成后的最小验证：

1. `dagger call test` 通过。
2. `dagger call build-control-plane-image`、`dagger call build-web-image`、`dagger call build-agent-dialog-image` 均能生成可发布 container。
3. `dagger call publish-local-k8s --tag="${IMAGE_TAG}"` 能推送三类镜像。
4. `dagger call promote-local-k8s --tag="${IMAGE_TAG}" --commit=false` 只修改 `deploy/gitops/local-k8s` 下的 Kustomize image override 和 `AGENT_DIALOG_IMAGE`。
5. `deploy/local-k8s/install-sealed-secrets.sh` 能安装或确认 Sealed Secrets controller Ready。
6. `deploy/local-k8s/seal-secrets.sh` 能生成 `deploy/gitops/local-k8s/k8s/sealed-secrets.yaml`，且仓库中没有明文 Secret YAML。
7. `kubectl kustomize deploy/gitops/local-k8s/k8s` 能渲染 manifest。
8. `deploy/local-k8s/bootstrap-argocd.sh` 能创建或更新 Argo CD Application。
9. Argo CD Application 进入 `Synced/Healthy`，且 `vibe-work-control-plane-secret`、`vibe-work-image-pull` 由 Sealed Secrets controller 解密创建。
10. `deploy/local-k8s/smoke.sh` 通过，Web、control-plane、OpenSandbox runtime 和 agent-dialog 基本链路可用。

## 后续演进

- 将 `server01-k8s` 从 Zadig API-first 迁移到 Dagger + Argo CD GitOps。
- 引入 Argo CD Image Updater 的 Git write-back，减少 Dagger 对 GitOps 文件的直接修改。
- 拆分独立 GitOps 仓库，支持 dev/staging/prod promotion。
- 将 Sealed Secrets 升级为 SOPS + KMS 或 External Secrets Operator，支持跨集群、多环境和集中轮转。
