# Web 工作台架构

## 定位

本主题合并 Web 工作台基础、React + shadcn 优化、前后端模块拆分和前端目录规范。它回答前端如何承载 Coze Code 风格体验。

## 技术栈

- React
- Vite
- TypeScript
- shadcn/ui
- Vitest

## 页面职责

`apps/web` 负责用户可见的项目工作台：

- 项目创建和项目列表。
- Task 创建、切换和状态展示。
- 项目级 AI 对话入口。
- 结构化 conversation event cards。
- 工作区文件列表和文件读取。
- 工作区文件编辑保存和新建文件路径入口。
- 预览 iframe。
- 部署入口、部署历史和部署详情。
- 输出和日志面板。

## 目录约定

当前前端已对齐参考项目的分层方式：

- `pages`：页面组合。
- `hooks`：页面状态和业务动作。
- `components/workbench`：工作台组件。
- `lib/workbench`：API client、格式化、事件映射等纯逻辑。
- `types`：共享类型。

`App` 应保持入口壳角色，不继续膨胀为巨型业务文件。

## 设计原则

- 前端体验必须跟随后端能力同步推进，不能只做 API。
- 用户主路径以项目级 `发送` 为核心。
- 调试和低层命令入口可以保留，但要收纳到高级区域。
- 事件驱动 UI：conversation events 触发运行面板联动。
- SSE 优先，轮询兜底。

## 当前边界

- workspace 删除、重命名、历史版本和长期持久化仍未实现。
- 预览仍是基于 task preview API 的 HTML iframe，不是完整 dev server。
- 视觉系统已用 shadcn 统一，但仍是 MVP 工作台，不是完整商业设计系统。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-28-web-workbench-foundation-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-web-workbench-foundation.md`
- `docs/archive/2026-04/summaries/2026-04-28-web-workbench-foundation-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-web-shadcn-optimization-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-web-shadcn-optimization.md`
- `docs/archive/2026-04/summaries/2026-04-28-web-shadcn-optimization-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-frontend-backend-modularization-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-frontend-backend-modularization.md`
- `docs/archive/2026-04/summaries/2026-04-28-frontend-backend-modularization-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-web-structure-convention-reference-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-web-structure-convention-reference.md`
- `docs/archive/2026-04/summaries/2026-04-29-web-structure-convention-reference-summary.md`
