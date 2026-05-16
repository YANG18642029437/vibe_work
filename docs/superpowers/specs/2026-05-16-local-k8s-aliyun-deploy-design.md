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
- `Deployment/Service`：
  - `control-plane`。
  - `web`。
  - `opensandbox-server`。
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

1. `kubectl -n vibe-work get pods`：postgres、opensandbox-server、control-plane、web 均 Ready。
2. `kubectl -n vibe-work port-forward svc/web 5173:80` 后浏览器可打开 Web。
3. `kubectl -n vibe-work port-forward svc/control-plane 8080:8080` 后 `/healthz` 返回 ok。
4. 创建项目后调用 `/projects/{projectId}/runtime` 能创建真实 OpenSandbox sandbox。
5. 返回的 `agentDialogPublicBaseUrl/healthz` 可从浏览器访问。
6. Web 工作台能创建 agent-dialog session、拉 SSE、发送一条消息。
7. Skill Center 上传/下载制品走 OSS。

## 待确认项

- OpenSandbox server 的本地 K8s 官方部署方式和镜像来源，需要按 OpenSandbox 当前版本确认。
- Web 镜像是静态 NGINX 交付，还是 Node/Vite preview 交付。推荐第一版用 NGINX 静态资源。
- 是否需要把 Postgres 也改用阿里云 RDS。当前按本地 K8s StatefulSet 设计。
