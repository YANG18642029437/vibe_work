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
  -> push 到 Argo CD 可访问的 Git remote

Argo CD Application
  -> 监听 deploy/gitops/local-k8s/k8s
  -> sync 到 docker-desktop / namespace vibe-work
```

## 非目标

- 不调整 control-plane、agent-dialog、Web 的业务行为。
- 不替换 server01/Zadig 部署链路；server01 后续可复用本次形成的 Dagger 和 GitOps 模式单独迁移。
- 不在第一阶段引入 Argo CD Image Updater、SOPS、Sealed Secrets 或 External Secrets。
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
    create-secrets.sh
    install-opensandbox.sh
    bootstrap-argocd.sh
    smoke.sh
    README.md

  gitops/
    local-k8s/
      application.template.yaml
      k8s/
        namespace.yaml
        opensandbox-values.yaml
        postgres.yaml
        control-plane-configmap.yaml
        control-plane.yaml
        web.yaml
        kustomization.yaml
```

`deploy/local-k8s/apply.sh` 不再作为日常部署入口。实施时可删除，或改为只提示使用 Argo CD，避免绕过 GitOps。

`deploy/local-k8s/build-push-images.sh` 不再作为镜像构建入口。实施时应删除或改为只提示使用 `dagger call release-local-k8s`，避免 Dockerfile 与 Dagger 双构建入口并存。

`deploy/local-k8s/k8s/opensandbox-values.yaml` 迁入 `deploy/gitops/local-k8s/k8s/opensandbox-values.yaml`，由 `install-opensandbox.sh` 读取 GitOps 目录中的 values。OpenSandbox chart 本身仍由本地脚本安装，不作为本应用 Argo CD Application 的资源同步。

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
- `publish-agent-dialog-base-images`：发布 agent-dialog 的两层低频基础镜像。
- `build-agent-dialog-image`：基于项目自有 agent-dialog toolchain base 组装高频变更的 agent-dialog runtime container。
- `publish-local-k8s`：按 `services` 参数调用一个或多个 Dagger build function 并推送对应镜像。
- `promote-local-k8s`：按 `services` 参数更新 `deploy/gitops/local-k8s/k8s/kustomization.yaml` 的 Kustomize `images`，以及 control-plane ConfigMap 中的 `AGENT_DIALOG_IMAGE`，可选择创建 Git commit。
- `release-local-k8s`：组合 `test -> publish-local-k8s -> promote-local-k8s`，作为日常本地 K8s 发布入口。

命令形态示例：

```bash
dagger call test
dagger call publish-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --services=agent-dialog
dagger call promote-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --services=agent-dialog --commit=false
dagger call release-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --services=agent-dialog --commit=true
```

Dagger 读取 registry、namespace、账号和密码时只使用参数或环境变量。密码通过 Dagger secret 注入，不进入日志或 Git。

Argo CD 只能看到 Git remote 上的提交。`release-local-k8s --commit=true` 只负责生成本地 Git commit；第一阶段默认不自动 `git push`，由用户人工 push 或在后续 CI 中增加受控 push 步骤。runbook 必须明确：未 push 前 Argo CD 不会看到新的 image tag 或 GitOps manifest。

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

`agent-dialog` 镜像拆成三层，由 Dagger 直接表达当前 Dockerfile 语义。拆分原因是 agent-dialog 应用代码变更频繁，但 OpenSandbox code-interpreter、系统工具、Codex CLI、pnpm 和 node-gyp 这类依赖变化较少；分层后可以减少日常构建时间、镜像推送体积和基础镜像不可控风险。

第一层是受控 OpenSandbox base mirror：

- upstream：`sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2`
- target：`${ACR_REGISTRY}/${ACR_NAMESPACE}/opensandbox-code-interpreter:v1.0.2`
- 职责：把外部 OpenSandbox base image 上传到本项目可控镜像仓库，减少外部 registry 可用性、权限、网络和供应链漂移对日常发布的影响。
- 更新频率：仅当 OpenSandbox base image 升级或需要安全修复时更新。

第二层是 agent-dialog toolchain base：

- base：`${ACR_REGISTRY}/${ACR_NAMESPACE}/opensandbox-code-interpreter:v1.0.2`
- install：`pnpm@10.33.0`、`node-gyp@11.4.2`、`@openai/codex@0.128.0`
- runtime files：`deploy/local-fake/fix-node-pty-permissions.sh`
- target：`${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog-toolchain:agent-dialog-toolchain-v1`
- 职责：封装 agent-dialog 之外的低频运行依赖和工具链。
- 更新频率：仅当 Node 工具链、Codex CLI、node-gyp、pnpm 或 OpenSandbox base 变化时更新。

第三层是 agent-dialog runtime：

- base：`${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog-toolchain:agent-dialog-toolchain-v1`
- build command：复制 `apps/agent-dialog/package.json`、`pnpm-lock.yaml`、`tsconfig.json` 后安装依赖，再复制 `apps/agent-dialog/src` 并执行 `pnpm build`
- runtime files：`apps/agent-dialog`、`deploy/opensandbox/start-agent-dialog-code-interpreter.sh`
- target：`${ACR_REGISTRY}/${ACR_NAMESPACE}/agent-dialog:local-k8s-${GIT_SHORT_SHA}`
- entrypoint：`/usr/local/bin/start-agent-dialog-code-interpreter.sh`
- exposed ports：`8080`、`8787`
- 职责：只承载高频变化的 agent-dialog 应用代码。

Dagger 需要提供独立函数发布低频基础镜像，日常 `release-local-k8s` 默认只构建并发布第三层 runtime；当低频依赖变化时，先显式执行 `publish-agent-dialog-base-images`，再执行日常 release。若 OpenSandbox base mirror 已存在但 toolchain 层需要重试或更新，可执行 `publish-agent-dialog-toolchain-image` 单独发布第二层。toolchain tag 第一阶段可使用 `agent-dialog-toolchain-v1`，后续随依赖组合变化递增。

## 镜像版本推进

第一阶段使用显式 tag：

```text
local-k8s-${GIT_SHORT_SHA}
```

Dagger 构建并推送：

- `control-plane:local-k8s-${GIT_SHORT_SHA}`
- `web:local-k8s-${GIT_SHORT_SHA}`
- `agent-dialog:local-k8s-${GIT_SHORT_SHA}`

agent-dialog 低频基础镜像使用独立 tag，不随每次应用代码提交变化：

- `opensandbox-code-interpreter:v1.0.2`
- `agent-dialog-toolchain:agent-dialog-toolchain-v1`

control-plane、web、agent-dialog 是三个独立发布单元，不要求每次一起构建、推送或部署。`publish-local-k8s`、`promote-local-k8s` 和 `release-local-k8s` 必须支持 `services` 参数，允许以下取值：

- `control-plane`
- `web`
- `agent-dialog`
- `all`

默认值建议为 `all`，但日常使用应根据实际变更范围传入更窄的服务集合。例如只修改 agent-dialog 时：

```bash
dagger call release-local-k8s \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --services=agent-dialog \
  --commit=true
```

然后按服务更新 GitOps 期望状态：

- `deploy/gitops/local-k8s/k8s/kustomization.yaml` 中的 control-plane image override。
- `deploy/gitops/local-k8s/k8s/kustomization.yaml` 中的 web image override。
- `deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml` 中的 `AGENT_DIALOG_IMAGE`。

如果 `services=agent-dialog`，只更新 `AGENT_DIALOG_IMAGE`，不得改动 control-plane/web 的 image override。如果 `services=web`，只更新 web image override。如果 `services=control-plane`，只更新 control-plane image override。`services=all` 才能同时更新三者。

`control-plane.yaml` 和 `web.yaml` 中的 image 可以保留为稳定逻辑名，例如 `vibe-work-control-plane:local`、`vibe-work-web:local`。实际 registry 和 tag 由 Kustomize `images` 字段覆盖，便于 Dagger 使用 `kustomize edit set image` 进行结构化更新。

`AGENT_DIALOG_IMAGE` 是 ConfigMap data 中的字符串，不属于 Kustomize `images` 的原生覆盖对象。`promote-local-k8s` 必须使用 YAML 解析或 `yq` 这类结构化工具更新该字段，不得用纯文本替换。

不使用固定 `local-k8s` tag 作为第一阶段发布版本，因为固定 tag 对 Argo CD diff、Kubernetes rollout 排查和 Git 回滚都不够清晰。

## Argo CD 接入

本项目不把 Argo CD 当成业务应用资源长期托管。`deploy/local-k8s/bootstrap-argocd.sh` 只用于本地实验环境一次性准备：

1. 检查当前 `kubectl` context 是 `docker-desktop`。
2. 检查或安装 Argo CD 到 `argocd` namespace。
3. 渲染并应用 `deploy/gitops/local-k8s/application.template.yaml`。
4. 输出 Argo CD UI 访问、应用状态和本地 smoke 命令。

`deploy/gitops/local-k8s/application.template.yaml` 指向当前仓库的 Git remote 和 GitOps 路径。模板中的变量由 `bootstrap-argocd.sh` 渲染到临时文件后 `kubectl apply`，不得把未渲染的 `${...}` 占位符直接提交给 Argo CD：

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

`VIBE_WORK_GIT_TARGET_REVISION` 默认取当前分支。当前分支上的 GitOps 提交必须 push 到 `repoURL` 后，Argo CD 才能同步。若用户在本地分支调试但远端不存在该分支，bootstrap 必须提示先 push 分支或显式指定已存在的 target revision。

## 本地 Bootstrap 顺序

首次初始化本地 K8s 环境时按以下顺序执行：

1. `deploy/local-k8s/create-secrets.sh`：从本地 `.env.*` 创建或更新 Kubernetes Secret。
2. `deploy/local-k8s/install-opensandbox.sh`：使用 `deploy/gitops/local-k8s/k8s/opensandbox-values.yaml` 安装 OpenSandbox。
3. `dagger call release-local-k8s --commit=true`：构建、发布镜像并更新 GitOps image refs。
4. `git push`：把 image refs 和 GitOps manifest 推到 Argo CD 可访问的 remote。
5. `deploy/local-k8s/bootstrap-argocd.sh`：创建或更新 Argo CD Application。
6. `deploy/local-k8s/smoke.sh`：端到端验收。

日常发布只需要执行第 3、4、6 步，并根据变更范围选择 `--services`；只有 secret、OpenSandbox 或 Argo CD Application 变化时才重复对应 bootstrap 步骤。

## Secret 边界

第一阶段不把 Secret 交给 Argo CD 管理，也不把 Secret 明文或密文提交进 Git。真实密钥只保存在本地 `.env.*` 或本地安全配置中，由 `create-secrets.sh` 注入当前本地 Kubernetes 集群。

- `deploy/local-k8s/.env.control-plane`
- `deploy/local-k8s/.env.agent-dialog`
- `deploy/local-k8s/.env.web`
- `deploy/local-k8s/with-env.sh`
- `deploy/local-k8s/create-secrets.sh`

`create-secrets.sh` 负责读取本地 `.env.control-plane` 和 `.env.agent-dialog`，创建或更新：

- `Secret/vibe-work-control-plane-secret`
- `Secret/vibe-work-image-pull`

GitOps 目录只保存非敏感资源：Namespace、ConfigMap、Deployment、Service、StatefulSet、PVC、Kustomize 配置和 Argo CD Application 模板。Deployment 可以引用 `vibe-work-control-plane-secret`、`vibe-work-image-pull`，但这些 Secret 必须由本地脚本预先创建。

`create-secrets.sh` 仍然是本地平台准备步骤，不是日常应用发布步骤。它可以在首次 bootstrap、密钥轮换、registry 凭据变更或本地集群重建后重复执行。脚本不得打印真实 secret value，也不得把 Secret YAML 落盘到仓库路径。

后续如果需要跨机器、跨集群、多环境和密钥轮转平台化，再评估 SOPS + KMS、Sealed Secrets 或 External Secrets Operator；第一阶段优先保持本地脚本注入 Secret，减少 GitOps 试点的外部依赖。

## 错误处理

- Dagger 缺少 registry、namespace 或 registry secret 时直接失败，并输出缺失变量名。
- Dagger 收到未知 service 名称时必须失败并列出允许值；不得回退为发布全部服务。
- Dagger build function 必须显式排除 `node_modules`、`.git`、`target`、`dagger/sdk` 等不应进入构建上下文的目录。
- Dagger 构建成功但 GitOps 更新失败时，不提交半成品；用户可以重新运行 `promote-local-k8s`。
- `promote-local-k8s` 如果发现 `kustomize` 不可用，必须直接失败；不得退化为脆弱的纯字符串替换。
- `promote-local-k8s` 如果发现 `yq` 或项目选定的 YAML 更新工具不可用，必须直接失败；不得用 `sed` 修改 `AGENT_DIALOG_IMAGE`。
- `create-secrets.sh` 如果缺少必需 `.env.*` 变量，必须直接失败并输出缺失变量名；不得输出真实 secret value。
- `create-secrets.sh` 必须使用 `kubectl create secret --dry-run=client -o yaml | kubectl apply -f -` 这类不落盘方式创建 Secret。
- `bootstrap-argocd.sh` 检测到非 `docker-desktop` context 时默认失败，除非用户显式传入覆盖变量。
- 渲染后的 Argo CD Application 的 repo/branch/path 不可用时，Argo CD 应显示 OutOfSync 或 Sync failed；runbook 需要提示优先检查 Git remote、目标分支和路径。
- Argo CD sync 后如果 Deployment 因 Secret 不存在而无法启动，优先检查是否已在当前 context 和 `vibe-work` namespace 执行 `create-secrets.sh`。
- smoke 失败时不回滚 Git；回滚通过 Git revert 或重新 promote 上一个 tag 完成。

## 验证

实施完成后的最小验证：

1. `dagger call test` 通过。
2. `dagger call publish-agent-dialog-base-images` 能发布 `opensandbox-code-interpreter:v1.0.2` 和 `agent-dialog-toolchain:agent-dialog-toolchain-v1`，重复执行应可复用缓存或快速跳过无变化内容。
3. `dagger call publish-agent-dialog-toolchain-image` 能在 base mirror 已存在时单独重建并发布 `agent-dialog-toolchain:agent-dialog-toolchain-v1`，不重新推送 OpenSandbox base mirror。
4. `dagger call build-control-plane-image`、`dagger call build-web-image`、`dagger call build-agent-dialog-image` 均能生成可发布 container。
5. `dagger call publish-local-k8s --tag="${IMAGE_TAG}" --services=agent-dialog` 只推送 agent-dialog runtime 镜像，不推送 control-plane/web，也不强制重建 agent-dialog 低频基础镜像。
6. `dagger call promote-local-k8s --tag="${IMAGE_TAG}" --services=agent-dialog --commit=false` 只修改 `AGENT_DIALOG_IMAGE`，不修改 control-plane/web image override。
7. `dagger call promote-local-k8s --tag="${IMAGE_TAG}" --services=all --commit=false` 能同时更新 control-plane/web image override 和 `AGENT_DIALOG_IMAGE`。
8. `deploy/local-k8s/create-secrets.sh` 能创建或更新 `vibe-work-control-plane-secret`、`vibe-work-image-pull`，且仓库中没有 Secret YAML。
9. `kubectl kustomize deploy/gitops/local-k8s/k8s` 能渲染 manifest。
10. `deploy/local-k8s/install-opensandbox.sh` 能使用 `deploy/gitops/local-k8s/k8s/opensandbox-values.yaml` 安装 OpenSandbox。
11. `git push` 后，`deploy/local-k8s/bootstrap-argocd.sh` 能创建或更新 Argo CD Application，且渲染后的 Application 中不存在 `${...}` 占位符。
12. Argo CD Application 进入 `Synced/Healthy`，且 Deployment 引用的 `vibe-work-control-plane-secret`、`vibe-work-image-pull` 已由本地脚本创建。
13. `deploy/local-k8s/smoke.sh` 通过，Web、control-plane、OpenSandbox runtime 和 agent-dialog 基本链路可用。

## 文档迁移

实施时必须同步更新当前入口文档，避免旧脚本继续被当成主路径：

- `README.md`：补充 Dagger + Argo CD GitOps 本地部署入口。
- `docs/runbooks/local-k8s-aliyun-deploy.md`：替换 `build-push-images.sh`、`create-secrets.sh`、`apply.sh` 流程。
- `docs/runbooks/smoke-tests.md` 和 `docs/runbooks/sandbox-preprod-deploy.md`：移除本地 K8s 路径中对 Dockerfile 构建的引用，server01 专用路径保留到后续迁移。
- `docs/.ai/doc-index.yaml` 和 `docs/.ai/module-index.yaml`：如新增 runbook 或模块入口，需要同步登记。

## 后续演进

- 将 `server01-k8s` 从 Zadig API-first 迁移到 Dagger + Argo CD GitOps。
- 引入 Argo CD Image Updater 的 Git write-back，减少 Dagger 对 GitOps 文件的直接修改。
- 拆分独立 GitOps 仓库，支持 dev/staging/prod promotion。
- 将本地 `create-secrets.sh` 模型升级为 SOPS + KMS、Sealed Secrets 或 External Secrets Operator，支持跨集群、多环境和集中轮转。
