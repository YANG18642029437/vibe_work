# Local K8s Aliyun Deployment Design

## 目标

把当前本地实验部署改成“本地 K8s 正式形态”：应用与 OpenSandbox 运行在当前 `docker-desktop` Kubernetes 集群中，业务镜像统一从阿里云 ACR 拉取，Skill Center 和制品对象存储统一使用阿里云 OSS。sandbox workspace 仍使用本地 K8s PVC，因为本地 `docker-desktop` 不能直接消费阿里云云盘或 NAS PVC。

## 当前环境事实

- Kubernetes context：`docker-desktop`。
- namespace：已有 `vibe-work`。
- StorageClass：已有默认 `standard`，provisioner 为 `rancher.io/local-path`。
- 现有 `deploy/` 只有 OpenSandbox agent-dialog 镜像 Dockerfile 和启动脚本，尚无 K8s manifests。
- 当前使用的阿里云 ACR registry：

```text
crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com
```

## 镜像约定

本地 K8s 正式形态使用以下镜像名，tag 初始统一为 `local-k8s`：

| 服务 | 镜像 |
|---|---|
| control-plane | `crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/control-plane:local-k8s` |
| web | `crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/web:local-k8s` |
| agent-dialog sandbox image | `crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:local-k8s` |

ACR 登录凭证只进入本机 Docker credential store 和 K8s `imagePullSecret`，不写入仓库。后续部署脚本只引用 registry、namespace、repository 和 tag。

## K8s 资源边界

新增目录建议为 `deploy/k8s/local-prod/`，使用 plain manifests 或 kustomize。第一版资源：

- `Namespace`：`vibe-work`，幂等保留。
- `Secret`：
  - `vibe-work-image-pull`：ACR 拉取凭证。
  - `vibe-work-control-plane-secret`：数据库密码、OpenSandbox API key、LLM gateway API key、callback token、OSS access key。
- `ConfigMap`：
  - `vibe-work-control-plane-config`：非敏感 control-plane 配置。
  - `vibe-work-web-config`：Web 构建或运行期公开配置。
- `Helm release`：
  - `opensandbox`：使用 OpenSandbox all-in-one chart，直接安装到 `vibe-work` namespace，同时包含 OpenSandbox Controller 和 OpenSandbox Server。
- `Deployment/Service`：
  - `control-plane`。
  - `web`。
- `StatefulSet/Service/PVC`：
  - `postgres`，用于本地正式形态的数据库。

对外访问第一版用 `kubectl port-forward`，不先引入 Ingress。这样可以先验证 OpenSandbox endpoint、SSE 和浏览器跨域路径，再决定是否接入 NGINX/Traefik。

## control-plane 关键配置

control-plane 在 K8s 中必须运行 OpenSandbox 模式：

```env
VIBE_WORK_SANDBOX_MODE=openSandbox
OPEN_SANDBOX_BASE_URL=http://opensandbox-server.vibe-work.svc.cluster.local:8081
OPEN_SANDBOX_USE_SERVER_PROXY=false
OPEN_SANDBOX_STARTUP_COMMAND=/usr/local/bin/start-agent-dialog-code-interpreter.sh
OPEN_SANDBOX_CODEX_SANDBOX_MODE=danger-full-access
OPEN_SANDBOX_WORKSPACE_PERSISTENCE_ENABLED=true
OPEN_SANDBOX_WORKSPACE_VOLUME_CLAIM_PREFIX=vibe-work
OPEN_SANDBOX_WORKSPACE_VOLUME_STORAGE_CLASS=standard
OPEN_SANDBOX_WORKSPACE_VOLUME_STORAGE=5Gi
OPEN_SANDBOX_WORKSPACE_VOLUME_ACCESS_MODES=ReadWriteOnce
AGENT_DIALOG_IMAGE=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:local-k8s
AGENT_DIALOG_PORT=8787
```

LLM gateway 和 OSS 配置由 K8s Secret 注入。control-plane 只注入统一 gateway 配置给 sandbox，不在自身派生 `OPENAI_*` 或 `ANTHROPIC_*`。

## OpenSandbox 部署

OpenSandbox server 直接部署在本地 K8s 的 `vibe-work` namespace。优先采用官方 all-in-one Helm chart，而不是手写 controller/server/CRD manifests。原因：

1. OpenSandbox server-only chart 要求先安装 OpenSandbox CRDs 和 controller。
2. all-in-one chart 同时安装 OpenSandbox Controller 和 OpenSandbox Server，适合本地正式化环境减少遗漏。
3. 官方 chart 已覆盖 server、controller、Service、RBAC 和 CRD 依赖关系。

第一版 Helm release：

```bash
helm dependency build kubernetes/charts/opensandbox
helm upgrade --install opensandbox kubernetes/charts/opensandbox \
  --namespace vibe-work \
  --create-namespace \
  -f deploy/k8s/local-prod/opensandbox-values.yaml
```

`opensandbox-values.yaml` 至少需要覆盖 OpenSandbox 组件 namespace 和 sandbox dataplane namespace。官方 chart 的 controller/server 默认 namespace 是 `opensandbox-system`，server 运行时默认在 `opensandbox` namespace 创建 sandbox；本项目本地正式形态统一压到 `vibe-work`。其中 `configToml` 是整体覆盖值，实施时必须保留官方默认 `[server]`、`[log]`、`[runtime]`、`[egress]` 等配置块，只把 `[kubernetes].namespace` 改为 `vibe-work`：

```yaml
opensandbox-controller:
  namespaceOverride: vibe-work

opensandbox-server:
  namespaceOverride: vibe-work
  server:
    gateway:
      enabled: true
      host: 127.0.0.1
      dataplaneNamespace: vibe-work
  configToml: |
    [kubernetes]
    namespace = "vibe-work"
```

本地第一版用 `kubectl port-forward` 暴露 gateway/server；如果 OpenSandbox 返回的 sandbox endpoint 无法被宿主机浏览器访问，再调整 `server.gateway.host`、gateway route mode 或切换 `OPEN_SANDBOX_USE_SERVER_PROXY=true`。

## OSS 配置

Skill Center / artifact 存储使用阿里云 OSS：

```env
VIBE_WORK_SKILL_STORAGE_PROVIDER=aliyun_oss
VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT=<from-secret-or-config>
VIBE_WORK_SKILL_STORAGE_ALIYUN_REGION=<from-secret-or-config>
VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET=<from-secret-or-config>
VIBE_WORK_SKILL_STORAGE_BASE_PATH=vibe-work/skills
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID=<secret>
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET=<secret>
```

endpoint、region、bucket 可放 ConfigMap；access key 必须放 Secret。

## 验收

第一版完成后执行：

1. `kubectl -n vibe-work get pods`：postgres、opensandbox controller/server、control-plane、web 均 Ready。
2. `kubectl -n vibe-work port-forward svc/web 5173:80` 后浏览器可打开 Web。
3. `kubectl -n vibe-work port-forward svc/control-plane 8080:8080` 后 `/healthz` 返回 ok。
4. 创建项目后调用 `/projects/{projectId}/runtime` 能创建真实 OpenSandbox sandbox。
5. 返回的 `agentDialogPublicBaseUrl/healthz` 可从浏览器访问。
6. Web 工作台能创建 agent-dialog session、拉 SSE、发送一条消息。
7. Skill Center 上传/下载制品走 OSS。

## 待确认项

- OpenSandbox chart 来源：直接拉取 `alibaba/OpenSandbox` 源码中的 `kubernetes/charts/opensandbox`，还是把 chart vendor 到本仓库。推荐第一版脚本按临时目录 clone，不 vendor 外部 chart。
- Web 镜像是静态 NGINX 交付，还是 Node/Vite preview 交付。推荐第一版用 NGINX 静态资源。
- 是否需要把 Postgres 也改用阿里云 RDS。当前按本地 K8s StatefulSet 设计。
