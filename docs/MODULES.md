# 模块清单

## 核心模块

| 模块 | 路径 | 语言 | 类型 | 职责 | 入口 | 常用命令 | 文档 |
|---|---|---|---|---|---|---|---|
| `control-plane` | `apps/control-plane` | Java | backend control-plane | 管理项目、session、sandbox 生命周期；通过 OpenSandbox 官方 JVM SDK 管理 sandbox；向 Web 下发 agent-dialog endpoint 和 runtime 信息 | `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java` | `bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test` | `docs/modules/control-plane/README.md` |
| `agent-dialog` | `apps/agent-dialog` | TypeScript | runtime service | 容器内 Agent Dialog；对接 Codex app-server、Claude SDK、fake provider；输出统一事件流并提供 workspace 文件、transcript、approval API | `apps/agent-dialog/src/index.ts` | `./deploy/local-fake/start-agent-dialog.sh`; `pnpm --dir apps/agent-dialog test`; `pnpm --dir apps/agent-dialog typecheck` | `docs/modules/agent-dialog/README.md` |
| `web` | `apps/web` | TypeScript / React | frontend workbench | 项目管理首页和项目工作台；直连 control-plane 与 agent-dialog；展示 chat、文件树、preview、approval | `apps/web/src/main.tsx` | `./deploy/local-fake/start-web.sh`; `pnpm --dir apps/web test`; `pnpm --dir apps/web typecheck`; `pnpm --dir apps/web build` | `docs/modules/web/README.md` |

## 模块依赖

| 模块 | 依赖 | 说明 |
|---|---|---|
| `web` | `control-plane`, `agent-dialog` | 通过 control-plane 创建/恢复项目 session，再直接访问 agent-dialog 的浏览器 API |
| `control-plane` | OpenSandbox, `agent-dialog` endpoint | 负责 sandbox 生命周期和 agent-dialog session 创建，不代理消息、SSE、文件读取 |
| `agent-dialog` | Codex app-server, Claude SDK, fake provider | 在 sandbox 内管理 agent runtime 和统一事件流 |

## 支撑目录

| 路径 | 用途 | 说明 |
|---|---|---|
| `deploy/opensandbox/` | OpenSandbox 镜像、Dockerfile 和启动脚本 | 作为 OpenSandbox 运行支撑目录引用，不建立独立模块文档包 |
| `deploy/local-fake/` | fake 本地调试配置、启动脚本和 smoke 脚本 | 包含 `with-env.sh`、`check-env.sh`、三服务启动脚本和 fake runtime smoke |
| `deploy/local-k8s/` | 本地 K8s/OpenSandbox 部署配置、manifest 和 smoke 脚本 | 包含镜像构建、Secret、OpenSandbox 安装、Kustomize apply 和 local-k8s smoke |
| `deploy/server01-k8s/` | server01/test Kubernetes 部署配置、manifest 和 smoke 脚本 | 复用 server01 `test` namespace 中的 OpenSandbox、CLIProxyAPI、registry 和 middleware PostgreSQL |
