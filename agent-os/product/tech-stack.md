# Tech Stack

## Frontend

- React 19
- Vite 8
- TypeScript
- shadcn/ui、Radix UI、Tailwind CSS 4
- TanStack Query
- CodeMirror、xterm.js、diff2html、PDF/Markdown/Office 预览相关组件

## Backend

- Java 21
- Spring Boot 3.5
- Maven 多模块工程
- MyBatis-Plus
- Flyway
- control-plane 负责项目、sandbox runtime、技能库、部署入口和对外 API 编排

## Agent Runtime

- Node.js / TypeScript
- Fastify
- Codex CLI / Codex app-server 集成
- Claude Agent SDK 集成
- SSE、WebSocket、PTY、文件预览、上传附件、会话索引和进程队列能力

## Database

- PostgreSQL 作为主要持久化方向
- H2 用于本地测试和部分 fake runtime 场景
- Flyway 管理 control-plane 数据库 schema

## Infrastructure

- OpenSandbox 作为 sandbox 生命周期和容器执行层
- Kubernetes 用于本地和 server01 准生产部署
- Docker / 阿里云 ACR 用于镜像构建与分发
- 阿里云 OSS 用于部分制品和 CLI 发布物存储
- Dagger、Argo CD、Zadig API-first 流程用于构建、GitOps promotion 和部署编排

## AI Assets

- 公司内部技能库
- 公司内部知识库
- 后续通过 MCP 将公司系统、知识资产和工具能力接入云端 AI 运行环境
