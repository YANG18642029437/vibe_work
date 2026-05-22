# web

## Summary

React + Vite + shadcn/ui 工作台，负责项目管理首页、项目工作台、Agent Dialog 对话区、workspace 文件树和 runtime preview UI。
文件预览支持源码高亮、Markdown 渲染、PDF/图片内嵌、CSV/XLSX 表格摘要和 DOCX 文本摘要；终端支持底部 compact dock 和放大 terminal tab 共享同一个 sandbox shell。

## Path

`apps/web`

## Tech Stack

- Language: TypeScript
- Framework: React
- Build Tool: Vite
- UI: shadcn/ui, Tailwind CSS, lucide-react
- Data Fetching: `@tanstack/react-query` in source
- Markdown Rendering: react-markdown, remark-gfm, rehype-highlight, highlight.js
- Test Runner: Vitest

## Responsibilities

- 展示项目管理首页，创建和筛选项目。
- 进入项目工作台时通过 control-plane 创建或恢复唯一 sandbox/session。
- 通过 agent-dialog 浏览器 API 发送消息、中断 turn、解决 approval、切换 model/mode。
- 连接 agent-dialog SSE，并在连接前预加载 transcript。
- 展示 workspace 文件树，并按 agent-dialog preview/raw 协议渲染源码、Markdown、PDF、图片、表格摘要和文档摘要。
- 展示 control-plane 返回的 preview descriptor。
- 展示共享 workspace terminal，底部终端是主入口，工具标签里的终端只是同一终端的放大视图。
- 提供工具总览页和版本控制页，展示 Git 状态、diff、log 和 AI Git 任务入口。
- 在安装 `vibe-work-local-intranet` 后展示“内网穿透”配置页，直连 agent-dialog 管理 allowlist、lease 和请求日志。

## Entry Points

- `apps/web/src/main.tsx`
- `apps/web/src/app.tsx`
- `apps/web/src/pages/project-management-page.tsx`
- `apps/web/src/pages/project-workspace-page.tsx`
- `apps/web/src/components/terminal/terminal-session-provider.tsx`
- `apps/web/src/components/terminal/terminal-panel.tsx`
- `apps/web/src/hooks/use-project-workspace-session.ts`
- `apps/web/src/hooks/use-agent-session-stream.ts`

## Read Next

- 架构与目录：`ARCHITECTURE.md`
- 修改历史：`TASKS.md`
- AgentEvent 规格：`../../../openspec/specs/agent-event/spec.md`
- Provider Capability 规格：`../../../openspec/specs/provider-capability/spec.md`
- Upload Attachment 规格：`../../../openspec/specs/upload-attachment/spec.md`
- 跨模块协议：`../../protocols/workspace-file-preview.md`
- Session Runtime 规格：`../../../openspec/specs/session-runtime/spec.md`
- 版本控制协议：`../../protocols/workspace-version-control.md`
- 终端协议：`../../protocols/workspace-terminal.md`
- 全局模块清单：`../../MODULES.md`

## Commands

- Run: `./deploy/local-fake/start-web.sh`
- Test: `pnpm --dir apps/web test`
- Typecheck: `pnpm --dir apps/web typecheck`
- Lint: `pnpm --dir apps/web lint`
- Build: `pnpm --dir apps/web build`

## Hard Rules

- 项目和 session 生命周期走 control-plane。
- 运行期消息、SSE、workspace 文件、transcript、approval 直接走 agent-dialog。
- UI 控件优先使用现有 shadcn/ui 组件和 lucide-react 图标。
- `agent-dialog` API client 负责 token/header/query 细节，组件不要拼接底层 URL。
- `AgentEvent` 合并、去重和状态派生放在 reducer，不散落到组件里。
- 当前源码和测试直接 import `@tanstack/react-query`；如果调整依赖或安装环境，必须确认 `apps/web/package.json` 与 lockfile 声明一致。
