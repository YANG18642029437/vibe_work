# 本地 K8s + 阿里云部署 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `vibe_work` 部署到本机 `docker-desktop` Kubernetes，并按正式形态使用阿里云 ACR 镜像、阿里云 OSS 对象存储、OpenSandbox all-in-one 和本地 PVC workspace。

**Architecture:** 先补齐 control-plane 到 sandbox 的网关模型配置透传，保证 K8s 环境里的 agent-dialog 能拿到真实模型目录。部署层只新增 Dockerfile、脚本、K8s manifests 和 runbook，不改 OpenSandbox 生命周期调用方式。镜像统一推送到阿里云 ACR，敏感值只从本机 `.env.*` 生成 Kubernetes Secret。

**Tech Stack:** Java 21、Spring Boot、Maven、React、Vite、NGINX、Docker、Kubernetes、kubectl、Kustomize、Helm、OpenSandbox 官方 Helm chart、Aliyun ACR、Aliyun OSS、PostgreSQL。

---

## 文件结构

- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
  - 让 `VIBE_WORK_LLM_GATEWAY_*` 成为 K8s 部署的主要网关配置输入，并保留 `OPENAI_*` 兼容入口。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java`
  - 增加 sandbox 网关 timeout 和模型目录字段。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
  - 把新增字段传入 OpenSandbox gateway。
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/OpenSandboxProperties.java`
  - 扩展 OpenSandbox 配置契约。
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
  - 创建 sandbox 时注入 `VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS` 和 `VIBE_WORK_LLM_GATEWAY_MODELS_JSON`。
- Modify: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`
  - 覆盖模型目录和 timeout 透传。
- Create: `deploy/control-plane.Dockerfile`
  - control-plane Maven 多阶段构建镜像。
- Create: `deploy/web.Dockerfile`
  - Web Vite 构建 + NGINX 静态交付镜像。
- Create: `deploy/web/nginx.conf`
  - SPA fallback 和 `/api` 到 control-plane 的集群内反向代理。
- Create: `scripts/deploy/build-push-local-k8s-images.sh`
  - 构建并推送 `control-plane`、`web`、`agent-dialog` 三个镜像。
- Create: `scripts/deploy/create-local-k8s-secrets.sh`
  - 从忽略提交的 `.env.*` 创建 ACR 拉取 Secret 和 control-plane Secret。
- Create: `scripts/deploy/install-opensandbox-local-k8s.sh`
  - 临时 clone OpenSandbox 官方仓库并安装 all-in-one Helm chart。
- Create: `scripts/deploy/apply-local-k8s.sh`
  - 应用本地正式形态 K8s manifests。
- Create: `scripts/deploy/smoke-local-k8s.sh`
  - 检查 pod、Service、healthz 和 Web 入口。
- Create: `deploy/k8s/local-prod/namespace.yaml`
  - `vibe-work` namespace。
- Create: `deploy/k8s/local-prod/postgres.yaml`
  - Postgres StatefulSet、Service 和 PVC。
- Create: `deploy/k8s/local-prod/control-plane-configmap.yaml`
  - control-plane 非敏感配置。
- Create: `deploy/k8s/local-prod/control-plane.yaml`
  - control-plane Deployment 和 Service。
- Create: `deploy/k8s/local-prod/web.yaml`
  - Web Deployment 和 Service。
- Create: `deploy/k8s/local-prod/opensandbox-values.yaml`
  - OpenSandbox all-in-one Helm values。
- Create: `deploy/k8s/local-prod/kustomization.yaml`
  - 本地正式形态 Kustomize 入口。
- Create: `docs/runbooks/local-k8s-aliyun-deploy.md`
  - 本地 K8s + 阿里云部署运行手册。
- Modify: `docs/runbooks/README.md`
  - 登记新 runbook。
- Modify: `README.md`
  - 登记本实施计划和 runbook。

---

## Task 0: 确认本机部署工具

**Files:**
- Verify: local machine

- [ ] **Step 1: 检查 Kubernetes、Docker、Helm**

Run:

```bash
kubectl config current-context
docker info >/dev/null
command -v helm
```

Expected: `kubectl` 当前 context 是 `docker-desktop`，Docker 可用，`command -v helm` 输出 Helm 可执行文件路径。

- [ ] **Step 2: 安装 Helm**

当前机器如果 `command -v helm` 无输出，Run:

```bash
brew install helm
helm version
```

Expected: `helm version` 输出版本信息。

- [ ] **Step 3: 确认 namespace 与 StorageClass**

Run:

```bash
kubectl create namespace vibe-work --dry-run=client -o yaml | kubectl apply -f -
kubectl get storageclass standard
```

Expected: `vibe-work` namespace 可用，`standard` StorageClass 存在。

---

## Task 1: 补齐 sandbox 网关模型配置透传

**Files:**
- Modify: `apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java`
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/OpenSandboxProperties.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
- Modify: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`

- [ ] **Step 1: 先写失败用例**

在 `AbstractOpenSandboxGatewayTest.injectsOnlyUnifiedGatewayEnvIntoSandbox` 中加入以下断言：

```java
    assertEquals("60000", env.get("VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS"));
    assertEquals(
        "[{\"id\":\"kimi-k2.6\",\"label\":\"Kimi K2.6\",\"provider\":\"codex\",\"runnerMode\":\"codex_app_server\"}]",
        env.get("VIBE_WORK_LLM_GATEWAY_MODELS_JSON")
    );
```

把同文件 `propertiesWithGateway()` 中 `new OpenSandboxProperties(...)` 的最后 2 个实参追加为：

```java
        "60000",
        "[{\"id\":\"kimi-k2.6\",\"label\":\"Kimi K2.6\",\"provider\":\"codex\",\"runnerMode\":\"codex_app_server\"}]"
```

把同文件 `properties(boolean workspacePersistenceEnabled)` 中 `new OpenSandboxProperties(...)` 的最后 2 个实参追加为：

```java
        "",
        ""
```

- [ ] **Step 2: 运行失败用例**

Run:

```bash
mvn -f apps/control-plane/pom.xml -pl control-plane-opensandbox -Dtest=AbstractOpenSandboxGatewayTest#injectsOnlyUnifiedGatewayEnvIntoSandbox test
```

Expected: 编译失败，提示 `OpenSandboxProperties` 构造参数数量不匹配。

- [ ] **Step 3: 扩展 OpenSandboxProperties**

把 `OpenSandboxProperties` record 末尾改成：

```java
    String workspaceVolumeStorageClass,
    String workspaceVolumeStorage,
    String workspaceVolumeAccessModes,
    String gatewayTimeoutMs,
    String gatewayModelsJson
) {
```

- [ ] **Step 4: 扩展 SandboxRuntimeProperties**

在 `SandboxRuntimeProperties.OpenSandboxConfig` 的 `openaiBaseUrl` 字段后加入：

```java
    /** 注入 sandbox 的统一 LLM 网关 timeout，单位毫秒。 */
    private String gatewayTimeoutMs;
    /** 注入 sandbox 的结构化模型目录 JSON。 */
    private String gatewayModelsJson;
```

- [ ] **Step 5: 扩展 application.yml**

把 `application.yml` 中 OpenSandbox 网关相关配置改成：

```yaml
      openai-api-key: ${VIBE_WORK_LLM_GATEWAY_API_KEY:${OPENAI_API_KEY:}}
      openai-base-url: ${VIBE_WORK_LLM_GATEWAY_BASE_URL:${OPENAI_BASE_URL:}}
      gateway-timeout-ms: ${VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS:60000}
      gateway-models-json: ${VIBE_WORK_LLM_GATEWAY_MODELS_JSON:}
```

- [ ] **Step 6: 扩展 ControlPlaneBeans 构造参数**

在 `ControlPlaneBeans` 创建 `OpenSandboxProperties` 时，把最后 2 个实参追加为：

```java
        defaultString(resolved.getGatewayTimeoutMs(), "60000"),
        defaultString(resolved.getGatewayModelsJson(), "")
```

- [ ] **Step 7: 注入 agent-dialog 网关环境变量**

在 `AbstractOpenSandboxGateway.agentDialogEnv()` 的 gateway enabled 分支中加入：

```java
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS", properties.gatewayTimeoutMs());
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_MODELS_JSON", properties.gatewayModelsJson());
```

修改后的分支应保持这个形态：

```java
    if (openaiBaseUrl != null && !openaiBaseUrl.isBlank()
        && properties.openaiApiKey() != null && !properties.openaiApiKey().isBlank()) {
      env.put("VIBE_WORK_LLM_GATEWAY_ENABLED", "true");
      env.put("VIBE_WORK_LLM_GATEWAY_BASE_URL", openaiBaseUrl);
      env.put("VIBE_WORK_LLM_GATEWAY_API_KEY", properties.openaiApiKey());
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS", properties.gatewayTimeoutMs());
      putIfPresent(env, "VIBE_WORK_LLM_GATEWAY_MODELS_JSON", properties.gatewayModelsJson());
    }
```

- [ ] **Step 8: 运行 control-plane 测试**

Run:

```bash
mvn -f apps/control-plane/pom.xml test
```

Expected: `BUILD SUCCESS`。

- [ ] **Step 9: 提交 Task 1**

```bash
git add apps/control-plane/control-plane-app/src/main/resources/application.yml \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java \
  apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java \
  apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/OpenSandboxProperties.java \
  apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java \
  apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java
git commit -m "fix: pass gateway model catalog to sandbox"
```

---

## Task 2: 增加 control-plane 与 Web 镜像

**Files:**
- Create: `deploy/control-plane.Dockerfile`
- Create: `deploy/web.Dockerfile`
- Create: `deploy/web/nginx.conf`

- [ ] **Step 1: 创建 control-plane Dockerfile**

Create `deploy/control-plane.Dockerfile`:

```dockerfile
FROM maven:3.9.9-eclipse-temurin-21 AS build

WORKDIR /workspace
COPY apps/control-plane/pom.xml apps/control-plane/pom.xml
COPY apps/control-plane/control-plane-common/pom.xml apps/control-plane/control-plane-common/pom.xml
COPY apps/control-plane/control-plane-agent-dialog/pom.xml apps/control-plane/control-plane-agent-dialog/pom.xml
COPY apps/control-plane/control-plane-postgres-mybatis/pom.xml apps/control-plane/control-plane-postgres-mybatis/pom.xml
COPY apps/control-plane/control-plane-sandbox-core/pom.xml apps/control-plane/control-plane-sandbox-core/pom.xml
COPY apps/control-plane/control-plane-opensandbox/pom.xml apps/control-plane/control-plane-opensandbox/pom.xml
COPY apps/control-plane/control-plane-app/pom.xml apps/control-plane/control-plane-app/pom.xml
RUN mvn -f apps/control-plane/pom.xml -pl control-plane-app -am dependency:go-offline

COPY apps/control-plane apps/control-plane
RUN mvn -f apps/control-plane/pom.xml -pl control-plane-app -am package -DskipTests

FROM eclipse-temurin:21-jre

WORKDIR /app
COPY --from=build /workspace/apps/control-plane/control-plane-app/target/control-plane-app-0.1.0.jar /app/control-plane-app.jar

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/control-plane-app.jar"]
```

- [ ] **Step 2: 创建 NGINX 配置**

Create `deploy/web/nginx.conf`:

```nginx
server {
  listen 80;
  server_name _;

  root /usr/share/nginx/html;
  index index.html;

  location /api/ {
    proxy_pass http://control-plane.vibe-work.svc.cluster.local:8080/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

- [ ] **Step 3: 创建 Web Dockerfile**

Create `deploy/web.Dockerfile`:

```dockerfile
FROM node:24-alpine AS build

WORKDIR /workspace
RUN corepack enable
COPY apps/web/package.json apps/web/package.json
COPY apps/web/pnpm-lock.yaml apps/web/pnpm-lock.yaml
RUN pnpm --dir apps/web install --frozen-lockfile

COPY apps/web apps/web
ENV VITE_CONTROL_PLANE_BASE_URL=/api
RUN pnpm --dir apps/web build

FROM nginx:1.27-alpine

COPY deploy/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html

EXPOSE 80
```

- [ ] **Step 4: 本地构建镜像**

Run:

```bash
docker build -f deploy/control-plane.Dockerfile -t vibe-work/control-plane:test .
docker build -f deploy/web.Dockerfile -t vibe-work/web:test .
```

Expected: 两个命令都成功完成。

- [ ] **Step 5: 验证镜像入口**

Run:

```bash
docker run --rm --entrypoint java vibe-work/control-plane:test -version
docker run --rm --entrypoint nginx vibe-work/web:test -t
```

Expected: Java 输出 21 版本；NGINX 输出 `syntax is ok` 和 `test is successful`。

- [ ] **Step 6: 提交 Task 2**

```bash
git add deploy/control-plane.Dockerfile deploy/web.Dockerfile deploy/web/nginx.conf
git commit -m "build: add local k8s app images"
```

---

## Task 3: 增加镜像构建推送脚本

**Files:**
- Create: `scripts/deploy/build-push-local-k8s-images.sh`

- [ ] **Step 1: 创建脚本**

Create `scripts/deploy/build-push-local-k8s-images.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

set -a
[[ -f "${ROOT_DIR}/.env.control-plane" ]] && source "${ROOT_DIR}/.env.control-plane"
[[ -f "${ROOT_DIR}/.env.agent-dialog" ]] && source "${ROOT_DIR}/.env.agent-dialog"
set +a

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_NAMESPACE:?ACR_NAMESPACE is required}"
: "${ACR_USERNAME:?ACR_USERNAME is required}"
: "${ACR_PASSWORD:?ACR_PASSWORD is required}"

TAG="${LOCAL_K8S_IMAGE_TAG:-local-k8s}"
CONTROL_PLANE_REPO="${CONTROL_PLANE_IMAGE_REPOSITORY:-control-plane}"
WEB_REPO="${WEB_IMAGE_REPOSITORY:-web}"
AGENT_DIALOG_REPO="${AGENT_DIALOG_IMAGE_REPOSITORY:-agent-dialog}"

CONTROL_PLANE_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/${CONTROL_PLANE_REPO}:${TAG}"
WEB_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/${WEB_REPO}:${TAG}"
AGENT_DIALOG_IMAGE_FULL="${ACR_REGISTRY}/${ACR_NAMESPACE}/${AGENT_DIALOG_REPO}:${TAG}"

printf '%s' "${ACR_PASSWORD}" | docker login --username "${ACR_USERNAME}" --password-stdin "${ACR_REGISTRY}"

docker build -f "${ROOT_DIR}/deploy/control-plane.Dockerfile" -t "${CONTROL_PLANE_IMAGE}" "${ROOT_DIR}"
docker build -f "${ROOT_DIR}/deploy/web.Dockerfile" -t "${WEB_IMAGE}" "${ROOT_DIR}"
docker build -f "${ROOT_DIR}/deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile" -t "${AGENT_DIALOG_IMAGE_FULL}" "${ROOT_DIR}"

docker push "${CONTROL_PLANE_IMAGE}"
docker push "${WEB_IMAGE}"
docker push "${AGENT_DIALOG_IMAGE_FULL}"

echo "Pushed:"
echo "  ${CONTROL_PLANE_IMAGE}"
echo "  ${WEB_IMAGE}"
echo "  ${AGENT_DIALOG_IMAGE_FULL}"
```

- [ ] **Step 2: 验证脚本语法**

Run:

```bash
chmod +x scripts/deploy/build-push-local-k8s-images.sh
bash -n scripts/deploy/build-push-local-k8s-images.sh
```

Expected: 无输出且退出码为 0。

- [ ] **Step 3: 执行构建推送**

Run:

```bash
./scripts/deploy/build-push-local-k8s-images.sh
```

Expected: ACR 登录成功，三个镜像全部 push 成功。

- [ ] **Step 4: 提交 Task 3**

```bash
git add scripts/deploy/build-push-local-k8s-images.sh
git commit -m "build: add local k8s image push script"
```

---

## Task 4: 增加本地正式形态 K8s manifests

**Files:**
- Create: `deploy/k8s/local-prod/namespace.yaml`
- Create: `deploy/k8s/local-prod/postgres.yaml`
- Create: `deploy/k8s/local-prod/control-plane-configmap.yaml`
- Create: `deploy/k8s/local-prod/control-plane.yaml`
- Create: `deploy/k8s/local-prod/web.yaml`
- Create: `deploy/k8s/local-prod/opensandbox-values.yaml`
- Create: `deploy/k8s/local-prod/kustomization.yaml`

- [ ] **Step 1: 创建 namespace manifest**

Create `deploy/k8s/local-prod/namespace.yaml`:

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: vibe-work
```

- [ ] **Step 2: 创建 Postgres manifest**

Create `deploy/k8s/local-prod/postgres.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: vibe-work
spec:
  ports:
    - name: postgres
      port: 5432
      targetPort: 5432
  selector:
    app: postgres
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
  namespace: vibe-work
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          imagePullPolicy: IfNotPresent
          ports:
            - containerPort: 5432
              name: postgres
          env:
            - name: POSTGRES_DB
              value: vibe_work
            - name: POSTGRES_USER
              value: postgres
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: vibe-work-control-plane-secret
                  key: CONTROL_PLANE_DB_PASSWORD
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
          volumeMounts:
            - name: postgres-data
              mountPath: /var/lib/postgresql/data
          readinessProbe:
            exec:
              command:
                - pg_isready
                - -U
                - postgres
                - -d
                - vibe_work
            initialDelaySeconds: 5
            periodSeconds: 5
          livenessProbe:
            exec:
              command:
                - pg_isready
                - -U
                - postgres
                - -d
                - vibe_work
            initialDelaySeconds: 20
            periodSeconds: 10
  volumeClaimTemplates:
    - metadata:
        name: postgres-data
      spec:
        accessModes:
          - ReadWriteOnce
        storageClassName: standard
        resources:
          requests:
            storage: 5Gi
```

- [ ] **Step 3: 创建 control-plane ConfigMap**

Create `deploy/k8s/local-prod/control-plane-configmap.yaml`:

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: vibe-work-control-plane-config
  namespace: vibe-work
data:
  CONTROL_PLANE_PORT: "8080"
  CONTROL_PLANE_DB_URL: jdbc:postgresql://postgres.vibe-work.svc.cluster.local:5432/vibe_work
  CONTROL_PLANE_DB_USER: postgres
  CONTROL_PLANE_FLYWAY_ENABLED: "true"
  CONTROL_PLANE_FLYWAY_VALIDATE_ON_MIGRATE: "true"
  CONTROL_PLANE_FLYWAY_IGNORE_MIGRATION_PATTERNS: "*:missing"
  VIBE_WORK_SANDBOX_MODE: openSandbox
  OPEN_SANDBOX_BASE_URL: http://opensandbox-server.vibe-work.svc.cluster.local:8081
  OPEN_SANDBOX_USE_SERVER_PROXY: "false"
  OPEN_SANDBOX_STARTUP_COMMAND: /usr/local/bin/start-agent-dialog-code-interpreter.sh
  OPEN_SANDBOX_CODEX_SANDBOX_MODE: danger-full-access
  OPEN_SANDBOX_RESOURCE_CPU: 1000m
  OPEN_SANDBOX_RESOURCE_MEMORY: 1Gi
  OPEN_SANDBOX_WORKSPACE_PERSISTENCE_ENABLED: "true"
  OPEN_SANDBOX_WORKSPACE_VOLUME_NAME: project-workspace
  OPEN_SANDBOX_WORKSPACE_VOLUME_CLAIM_PREFIX: vibe-work
  OPEN_SANDBOX_WORKSPACE_VOLUME_CREATE_IF_NOT_EXISTS: "true"
  OPEN_SANDBOX_WORKSPACE_VOLUME_DELETE_ON_SANDBOX_TERMINATION: "false"
  OPEN_SANDBOX_WORKSPACE_VOLUME_STORAGE_CLASS: standard
  OPEN_SANDBOX_WORKSPACE_VOLUME_STORAGE: 5Gi
  OPEN_SANDBOX_WORKSPACE_VOLUME_ACCESS_MODES: ReadWriteOnce
  AGENT_DIALOG_IMAGE: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:local-k8s
  AGENT_DIALOG_PORT: "8787"
  VIBE_WORK_LLM_GATEWAY_ENABLED: "true"
  VIBE_WORK_LLM_GATEWAY_BASE_URL: http://61.184.12.127:31317/v1
  VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS: "60000"
  VIBE_WORK_LLM_GATEWAY_MODELS_JSON: >-
    [{"id":"gpt-5.5","label":"GPT-5.5","provider":"codex","runnerMode":"codex_app_server"},{"id":"gpt-5.4","label":"GPT-5.4","provider":"codex","runnerMode":"codex_app_server"},{"id":"kimi-k2.6","label":"Kimi K2.6","provider":"codex","runnerMode":"codex_app_server"},{"id":"kimi-k2.5","label":"Kimi K2.5","provider":"codex","runnerMode":"codex_app_server"},{"id":"deepseek-v4-flash","label":"DeepSeek V4 Flash","provider":"codex","runnerMode":"codex_app_server"},{"id":"deepseek-v4-pro","label":"DeepSeek V4 Pro","provider":"codex","runnerMode":"codex_app_server"}]
  VIBE_WORK_SKILL_STORAGE_PROVIDER: aliyun_oss
  VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT: oss-cn-beijing.aliyuncs.com
  VIBE_WORK_SKILL_STORAGE_ALIYUN_REGION: cn-beijing
  VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET: vibe-work-dev
  VIBE_WORK_SKILL_STORAGE_BASE_PATH: vibe-work
  VIBE_WORK_SKILL_MAX_UPLOAD_BYTES: "52428800"
```

- [ ] **Step 4: 创建 control-plane Deployment**

Create `deploy/k8s/local-prod/control-plane.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: control-plane
  namespace: vibe-work
spec:
  ports:
    - name: http
      port: 8080
      targetPort: 8080
  selector:
    app: control-plane
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: control-plane
  namespace: vibe-work
spec:
  replicas: 1
  selector:
    matchLabels:
      app: control-plane
  template:
    metadata:
      labels:
        app: control-plane
    spec:
      imagePullSecrets:
        - name: vibe-work-image-pull
      containers:
        - name: control-plane
          image: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/control-plane:local-k8s
          imagePullPolicy: Always
          ports:
            - containerPort: 8080
              name: http
          envFrom:
            - configMapRef:
                name: vibe-work-control-plane-config
            - secretRef:
                name: vibe-work-control-plane-secret
          readinessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 20
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 40
            periodSeconds: 10
```

- [ ] **Step 5: 创建 Web Deployment**

Create `deploy/k8s/local-prod/web.yaml`:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: web
  namespace: vibe-work
spec:
  ports:
    - name: http
      port: 80
      targetPort: 80
  selector:
    app: web
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: vibe-work
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      imagePullSecrets:
        - name: vibe-work-image-pull
      containers:
        - name: web
          image: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/web:local-k8s
          imagePullPolicy: Always
          ports:
            - containerPort: 80
              name: http
          readinessProbe:
            httpGet:
              path: /
              port: 80
            initialDelaySeconds: 5
            periodSeconds: 5
          livenessProbe:
            httpGet:
              path: /
              port: 80
            initialDelaySeconds: 20
            periodSeconds: 10
```

- [ ] **Step 6: 创建 OpenSandbox values**

Create `deploy/k8s/local-prod/opensandbox-values.yaml`:

```yaml
opensandbox-controller:
  namespaceOverride: vibe-work
  controller:
    replicaCount: 1

opensandbox-server:
  namespaceOverride: vibe-work
  server:
    replicaCount: 1
    gateway:
      enabled: true
      host: 127.0.0.1
      dataplaneNamespace: vibe-work
  configToml: |
    [server]
    host = "0.0.0.0"
    port = 80
    api_key = ""

    [log]
    level = "INFO"

    [runtime]
    type = "kubernetes"
    execd_image = "sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/execd:v1.0.16"

    [kubernetes]
    kubeconfig_path = ""
    namespace = "vibe-work"
    informer_enabled = true
    informer_resync_seconds = 300
    informer_watch_timeout_seconds = 60
    snapshot_create_timeout_seconds = 900
    workload_provider = "batchsandbox"
    batchsandbox_template_file = "/etc/opensandbox/example.batchsandbox-template.yaml"

    [egress]
    image = "sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/egress:v1.0.11"
    mode = "dns+nft"
```

- [ ] **Step 7: 创建 Kustomize 入口**

Create `deploy/k8s/local-prod/kustomization.yaml`:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - namespace.yaml
  - postgres.yaml
  - control-plane-configmap.yaml
  - control-plane.yaml
  - web.yaml
```

- [ ] **Step 8: 验证 manifests 可渲染**

Run:

```bash
kubectl kustomize deploy/k8s/local-prod
```

Expected: 输出 namespace、postgres、control-plane、web 资源 YAML，命令退出码为 0。

- [ ] **Step 9: 提交 Task 4**

```bash
git add deploy/k8s/local-prod
git commit -m "deploy: add local k8s manifests"
```

---

## Task 5: 增加 Secret、OpenSandbox 和应用部署脚本

**Files:**
- Create: `scripts/deploy/create-local-k8s-secrets.sh`
- Create: `scripts/deploy/install-opensandbox-local-k8s.sh`
- Create: `scripts/deploy/apply-local-k8s.sh`

- [ ] **Step 1: 创建 Secret 脚本**

Create `scripts/deploy/create-local-k8s-secrets.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

set -a
[[ -f "${ROOT_DIR}/.env.control-plane" ]] && source "${ROOT_DIR}/.env.control-plane"
[[ -f "${ROOT_DIR}/.env.agent-dialog" ]] && source "${ROOT_DIR}/.env.agent-dialog"
set +a

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_USERNAME:?ACR_USERNAME is required}"
: "${ACR_PASSWORD:?ACR_PASSWORD is required}"
: "${CONTROL_PLANE_DB_PASSWORD:?CONTROL_PLANE_DB_PASSWORD is required}"
: "${VIBE_WORK_LLM_GATEWAY_API_KEY:?VIBE_WORK_LLM_GATEWAY_API_KEY is required}"
: "${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID:?VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID is required}"
: "${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET:?VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET is required}"

kubectl create namespace "${NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f -

kubectl -n "${NAMESPACE}" create secret docker-registry vibe-work-image-pull \
  --docker-server="${ACR_REGISTRY}" \
  --docker-username="${ACR_USERNAME}" \
  --docker-password="${ACR_PASSWORD}" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n "${NAMESPACE}" create secret generic vibe-work-control-plane-secret \
  --from-literal=CONTROL_PLANE_DB_PASSWORD="${CONTROL_PLANE_DB_PASSWORD}" \
  --from-literal=OPEN_SANDBOX_API_KEY="${OPEN_SANDBOX_API_KEY:-}" \
  --from-literal=VIBE_WORK_LLM_GATEWAY_API_KEY="${VIBE_WORK_LLM_GATEWAY_API_KEY}" \
  --from-literal=AGENT_DIALOG_TOKEN="${AGENT_DIALOG_TOKEN:-}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET}" \
  --dry-run=client -o yaml | kubectl apply -f -
```

- [ ] **Step 2: 创建 OpenSandbox 安装脚本**

Create `scripts/deploy/install-opensandbox-local-k8s.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"
WORK_DIR="${TMPDIR:-/tmp}/vibe-work-opensandbox-chart"
REPO_DIR="${WORK_DIR}/OpenSandbox"

rm -rf "${WORK_DIR}"
mkdir -p "${WORK_DIR}"
git clone --depth 1 https://github.com/alibaba/opensandbox.git "${REPO_DIR}"

helm dependency build "${REPO_DIR}/kubernetes/charts/opensandbox"
helm upgrade --install opensandbox "${REPO_DIR}/kubernetes/charts/opensandbox" \
  --namespace "${NAMESPACE}" \
  --create-namespace \
  -f "${ROOT_DIR}/deploy/k8s/local-prod/opensandbox-values.yaml"

kubectl -n "${NAMESPACE}" rollout status deployment/opensandbox-controller-manager --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/opensandbox-server --timeout=180s
```

- [ ] **Step 3: 创建应用部署脚本**

Create `scripts/deploy/apply-local-k8s.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

kubectl apply -k "${ROOT_DIR}/deploy/k8s/local-prod"
kubectl -n "${NAMESPACE}" rollout status statefulset/postgres --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/control-plane --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/web --timeout=180s
```

- [ ] **Step 4: 验证脚本语法**

Run:

```bash
chmod +x scripts/deploy/create-local-k8s-secrets.sh \
  scripts/deploy/install-opensandbox-local-k8s.sh \
  scripts/deploy/apply-local-k8s.sh
bash -n scripts/deploy/create-local-k8s-secrets.sh
bash -n scripts/deploy/install-opensandbox-local-k8s.sh
bash -n scripts/deploy/apply-local-k8s.sh
```

Expected: 三个 `bash -n` 命令都无输出且退出码为 0。

- [ ] **Step 5: 创建 Secret 并安装 OpenSandbox**

Run:

```bash
./scripts/deploy/create-local-k8s-secrets.sh
./scripts/deploy/install-opensandbox-local-k8s.sh
```

Expected: `vibe-work-image-pull`、`vibe-work-control-plane-secret` 创建成功，`opensandbox-server` rollout 成功。

- [ ] **Step 6: 部署应用 manifests**

Run:

```bash
./scripts/deploy/apply-local-k8s.sh
```

Expected: postgres、control-plane、web rollout 全部成功。

- [ ] **Step 7: 提交 Task 5**

```bash
git add scripts/deploy/create-local-k8s-secrets.sh \
  scripts/deploy/install-opensandbox-local-k8s.sh \
  scripts/deploy/apply-local-k8s.sh
git commit -m "deploy: add local k8s deploy scripts"
```

---

## Task 6: 增加本地 K8s smoke 脚本

**Files:**
- Create: `scripts/deploy/smoke-local-k8s.sh`

- [ ] **Step 1: 创建 smoke 脚本**

Create `scripts/deploy/smoke-local-k8s.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"
CONTROL_PLANE_PORT="${LOCAL_K8S_CONTROL_PLANE_PORT:-18080}"
WEB_PORT="${LOCAL_K8S_WEB_PORT:-15173}"

cleanup() {
  jobs -p | xargs -r kill
}
trap cleanup EXIT

kubectl -n "${NAMESPACE}" get pods
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=postgres --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=control-plane --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=web --timeout=180s

kubectl -n "${NAMESPACE}" port-forward svc/control-plane "${CONTROL_PLANE_PORT}:8080" >/tmp/vibe-work-control-plane-port-forward.log 2>&1 &
kubectl -n "${NAMESPACE}" port-forward svc/web "${WEB_PORT}:80" >/tmp/vibe-work-web-port-forward.log 2>&1 &
sleep 3

curl -fsS "http://127.0.0.1:${CONTROL_PLANE_PORT}/healthz"
curl -fsS "http://127.0.0.1:${WEB_PORT}/" >/dev/null

echo
echo "Smoke passed:"
echo "  control-plane: http://127.0.0.1:${CONTROL_PLANE_PORT}"
echo "  web:           http://127.0.0.1:${WEB_PORT}"
```

- [ ] **Step 2: 验证脚本语法**

Run:

```bash
chmod +x scripts/deploy/smoke-local-k8s.sh
bash -n scripts/deploy/smoke-local-k8s.sh
```

Expected: 无输出且退出码为 0。

- [ ] **Step 3: 执行 smoke**

Run:

```bash
./scripts/deploy/smoke-local-k8s.sh
```

Expected: 输出 `Smoke passed`，并给出 control-plane 和 Web 本地访问地址。

- [ ] **Step 4: 提交 Task 6**

```bash
git add scripts/deploy/smoke-local-k8s.sh
git commit -m "test: add local k8s deploy smoke"
```

---

## Task 7: 增加 runbook 与索引

**Files:**
- Create: `docs/runbooks/local-k8s-aliyun-deploy.md`
- Modify: `docs/runbooks/README.md`
- Modify: `README.md`

- [ ] **Step 1: 创建 runbook**

Create `docs/runbooks/local-k8s-aliyun-deploy.md`:

```markdown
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
VIBE_WORK_LLM_GATEWAY_API_KEY
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID
VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET
```

## 部署步骤

```bash
./scripts/deploy/build-push-local-k8s-images.sh
./scripts/deploy/create-local-k8s-secrets.sh
./scripts/deploy/install-opensandbox-local-k8s.sh
./scripts/deploy/apply-local-k8s.sh
./scripts/deploy/smoke-local-k8s.sh
```

## 打开 Web

```bash
kubectl -n vibe-work port-forward svc/web 5173:80
```

浏览器打开 `http://127.0.0.1:5173/`。

## control-plane health

```bash
kubectl -n vibe-work port-forward svc/control-plane 8080:8080
curl -fsS http://127.0.0.1:8080/healthz
```

## 排查

查看应用日志：

```bash
kubectl -n vibe-work logs deploy/control-plane
kubectl -n vibe-work logs deploy/web
kubectl -n vibe-work logs statefulset/postgres
```

查看 OpenSandbox 资源：

```bash
kubectl -n vibe-work get pods,svc
kubectl -n vibe-work logs deploy/opensandbox-server
```

查看 Secret 是否存在：

```bash
kubectl -n vibe-work get secret vibe-work-image-pull
kubectl -n vibe-work get secret vibe-work-control-plane-secret
```
```

- [ ] **Step 2: 更新 runbook README**

在 `docs/runbooks/README.md` 表格中加入：

```markdown
| `local-k8s-aliyun-deploy.md` | 当前可执行 | 本地 K8s 正式化部署：ACR 镜像、OSS 对象存储、OpenSandbox all-in-one 和 smoke |
```

- [ ] **Step 3: 更新根 README**

在 `README.md` 的实施计划列表中加入：

```markdown
- `docs/superpowers/plans/2026-05-16-local-k8s-aliyun-deploy-plan.md`：本地 K8s + 阿里云部署实施计划，覆盖网关模型透传、镜像构建推送、K8s manifests、OpenSandbox Helm、Secret、runbook 和 smoke。
```

在 `README.md` 的 runbook 列表中加入：

```markdown
- `docs/runbooks/local-k8s-aliyun-deploy.md`：本地 K8s 正式化部署、阿里云 ACR/OSS、OpenSandbox all-in-one 和 smoke。
```

- [ ] **Step 4: 验证文档索引**

Run:

```bash
rg -n "local-k8s-aliyun-deploy" README.md docs/runbooks/README.md docs/runbooks/local-k8s-aliyun-deploy.md
```

Expected: 三个文件都能搜索到 `local-k8s-aliyun-deploy`。

- [ ] **Step 5: 提交 Task 7**

```bash
git add docs/runbooks/local-k8s-aliyun-deploy.md docs/runbooks/README.md README.md
git commit -m "docs: add local k8s aliyun deploy runbook"
```

---

## Task 8: 最终部署验收

**Files:**
- Verify: `apps/control-plane`
- Verify: `apps/web`
- Verify: `deploy`
- Verify: `scripts/deploy`
- Verify: `docs`

- [ ] **Step 1: 运行 control-plane 测试**

Run:

```bash
mvn -f apps/control-plane/pom.xml test
```

Expected: `BUILD SUCCESS`。

- [ ] **Step 2: 运行 agent-dialog 测试**

Run:

```bash
pnpm --dir apps/agent-dialog test
```

Expected: 测试全部通过。

- [ ] **Step 3: 运行 Web 测试与构建**

Run:

```bash
pnpm --dir apps/web test
pnpm --dir apps/web build
```

Expected: 测试通过，Vite 构建成功。

- [ ] **Step 4: 验证 Docker 镜像构建**

Run:

```bash
docker build -f deploy/control-plane.Dockerfile -t vibe-work/control-plane:test .
docker build -f deploy/web.Dockerfile -t vibe-work/web:test .
docker build -f deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile -t vibe-work/agent-dialog:test .
```

Expected: 三个镜像全部构建成功。

- [ ] **Step 5: 验证脚本和 manifests**

Run:

```bash
bash -n scripts/deploy/build-push-local-k8s-images.sh
bash -n scripts/deploy/create-local-k8s-secrets.sh
bash -n scripts/deploy/install-opensandbox-local-k8s.sh
bash -n scripts/deploy/apply-local-k8s.sh
bash -n scripts/deploy/smoke-local-k8s.sh
kubectl kustomize deploy/k8s/local-prod
```

Expected: `bash -n` 均无输出，`kubectl kustomize` 输出完整资源 YAML。

- [ ] **Step 6: 执行本地 K8s 部署 smoke**

Run:

```bash
./scripts/deploy/build-push-local-k8s-images.sh
./scripts/deploy/create-local-k8s-secrets.sh
./scripts/deploy/install-opensandbox-local-k8s.sh
./scripts/deploy/apply-local-k8s.sh
./scripts/deploy/smoke-local-k8s.sh
```

Expected: 三个镜像推送成功，OpenSandbox、Postgres、control-plane、web 全部 Ready，smoke 输出 `Smoke passed`。

- [ ] **Step 7: 浏览器验收**

Run:

```bash
kubectl -n vibe-work port-forward svc/web 5173:80
```

Expected: Chrome 打开 `http://127.0.0.1:5173/` 后能进入工作台；创建项目并进入 runtime 后，Agent Dialog 模型选择器展示 `GPT-5.5`、`GPT-5.4`、`Kimi K2.6`、`Kimi K2.5`、`DeepSeek V4 Flash`、`DeepSeek V4 Pro`，不展示 `自动`。

- [ ] **Step 8: 最终状态检查**

Run:

```bash
git status --short
```

Expected: 工作区干净。
