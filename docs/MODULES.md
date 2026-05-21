# 模块清单

## 核心模块

| 模块 | 路径 | 语言 | 类型 | 职责 | 入口 | 常用命令 | 文档 |
|---|---|---|---|---|---|---|---|
| `control-plane` | `apps/control-plane` | Java | backend control-plane | 管理项目、session、sandbox 生命周期；通过 OpenSandbox 官方 JVM SDK 管理 sandbox；向 Web 下发 agent-dialog endpoint 和 runtime 信息 | `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/ControlPlaneApplication.java` | `bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test` | `docs/modules/control-plane/README.md` |
| `agent-dialog` | `apps/agent-dialog` | TypeScript | runtime service | 容器内 Agent Dialog；对接 Codex app-server、Claude SDK、fake provider；输出统一事件流并提供 workspace 文件、transcript、approval API | `apps/agent-dialog/src/index.ts` | `./deploy/local-fake/start-agent-dialog.sh`; `pnpm --dir apps/agent-dialog test`; `pnpm --dir apps/agent-dialog typecheck` | `docs/modules/agent-dialog/README.md` |
| `web` | `apps/web` | TypeScript / React | frontend workbench | 项目管理首页和项目工作台；直连 control-plane 与 agent-dialog；展示 chat、文件树、preview、approval | `apps/web/src/main.tsx` | `./deploy/local-fake/start-web.sh`; `pnpm --dir apps/web test`; `pnpm --dir apps/web typecheck`; `pnpm --dir apps/web build` | `docs/modules/web/README.md` |
| `vibe-work-cli` | `apps/vibe-work-cli` | Rust | local CLI | 用户电脑本机 CLI；当前提供 `vibe-work local-intranet connect`，通过 WebSocket 主动连接 agent-dialog 并执行 allowlist 内 HTTP/HTTPS 请求 | `apps/vibe-work-cli/src/main.rs` | `cargo test --manifest-path apps/vibe-work-cli/Cargo.toml`; `cargo check --manifest-path apps/vibe-work-cli/Cargo.toml` | `docs/protocols/local-intranet.md` |

## 模块依赖

| 模块 | 依赖 | 说明 |
|---|---|---|
| `web` | `control-plane`, `agent-dialog` | 通过 control-plane 创建/恢复项目 session，再直接访问 agent-dialog 的浏览器 API |
| `control-plane` | OpenSandbox, `agent-dialog` endpoint | 负责 sandbox 生命周期和 agent-dialog session 创建，不代理消息、SSE、文件读取 |
| `agent-dialog` | Codex app-server, Claude SDK, fake provider | 在 sandbox 内管理 agent runtime 和统一事件流 |

## 支撑目录

| 路径 | 用途 | 说明 |
|---|---|---|
| `dagger/` | Dagger 镜像构建与发布模块 | 负责三服务镜像、agent-dialog 分层镜像、local-k8s 选择性发布和 GitOps promotion dry-run |
| `deploy/opensandbox/` | OpenSandbox 容器启动脚本 | 保留 `start-agent-dialog-code-interpreter.sh` 等 runtime 启动资产，不再维护 Dockerfile 构建入口 |
| `deploy/local-fake/` | fake 本地调试配置、启动脚本和 smoke 脚本 | 包含 `with-env.sh`、`check-env.sh`、三服务启动脚本和 fake runtime smoke |
| `deploy/gitops/local-k8s/` | 本地 K8s GitOps manifest | Argo CD 监听路径，包含 Kustomize 资源和 Application 模板 |
| `deploy/local-k8s/` | 本地 K8s/OpenSandbox 平台辅助脚本和 smoke 脚本 | 包含 Secret 注入、OpenSandbox 安装、Argo CD bootstrap、GitOps promotion 和 local-k8s smoke |
| `deploy/server01-k8s/` | server01/test Kubernetes 部署配置、manifest 和 smoke 脚本 | 复用 server01 `test` namespace 中的 OpenSandbox、CLIProxyAPI、registry 和 middleware PostgreSQL |
