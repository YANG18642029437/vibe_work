# Web 前端结构优化（React + shadcn）完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 需求

将 `apps/web` 前端结构优化为 React + shadcn 组件体系，保持项目创建、AI 执行、文件/日志、预览、部署主路径可用。

## 完成内容

1. 完成 shadcn 基础配置：
   - `components.json`
   - Tailwind v4 + `@tailwindcss/vite`
   - `@/*` import alias
2. 新增并接入 shadcn 组件：
   - `button`、`card`、`input`、`textarea`、`badge`、`separator`
   - `src/lib/utils.ts` (`cn` 工具)
3. 重构 `App.tsx`：
   - 三栏工作台结构保持不变，UI 全量切换为 shadcn 组件组合。
   - 保留“AI 执行 / 运行任务 / 预览 / 部署 / 文件查看”交互能力。
4. 样式入口迁移：
   - 启用 `src/index.css` 主题变量和 Tailwind/shadcn 导入。
   - 删除废弃 `src/styles.css`。
5. 修复回归：
   - `CardTitle` 默认非 heading，导致测试无法按 role 查询；已在项目工作台标题处改用 `h1` 语义元素。

## 验证记录

```bash
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `web test`：`Test Files 2 passed`、`Tests 7 passed`
- `web build`：exit code 0
- `control-plane test`：`tests 44`、`pass 44`、`fail 0`
- `control-plane build`：exit code 0
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## 页面可用性说明

本轮可用工具集中未检索到 Browser Use 可调用接口，采用等价可用性验证：

1. React Testing Library 覆盖创建项目、AI 执行、预览、部署、文件显示主路径。
2. 前端生产构建通过，确保组件与样式链路完整。
3. 同阶段 Docker/K8s smoke（见 `2026-04-28-task-ai-run-entry-summary.md`）验证前后端与 sandbox 执行闭环。

## 下一步建议

1. 增加 `Tabs`/`Resizable` 以进一步优化日志、文件、部署面板的信息密度。
2. 补充移动端断点下的可用性测试（按钮换行、面板高度限制、滚动体验）。
