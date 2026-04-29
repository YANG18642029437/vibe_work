# Web 文件拆分规范对齐（参考 skill-hub-admin）完成总结

日期：2026-04-29  
分支：`codex/coze-mvp-foundation`

## 需求

前端文件拆分与开发规范参考：

- `/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub/skill-hub-admin`

目标是让 `apps/web` 从单文件重编排模式升级为可长期维护的分层结构。

## 完成内容

1. 完成目录分层重构：
   - `src/pages/WorkbenchPage.tsx`
   - `src/hooks/use-workbench-page.ts`
   - `src/lib/workbench/api.ts`
   - `src/lib/workbench/constants.ts`
   - `src/lib/workbench/formatters.ts`
   - `src/types/workbench.ts`
2. `App.tsx` 已收敛为入口壳，仅负责挂载 `WorkbenchPage`。
3. Workbench 组件导入路径已迁移到新分层目录。
4. API 测试已切换到新 API 模块路径（`@/lib/workbench/api`）。
5. 已删除旧聚合文件，避免双轨结构并存：
   - `src/api.ts`
   - `src/types.ts`
   - `src/workbench-constants.ts`
   - `src/workbench-formatters.ts`
6. 新增 `apps/web/README.md`，固化前端拆分与开发约束。

## 验证记录

```bash
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
```

结果：

- `web test`：`Test Files 2 passed`、`Tests 10 passed`
- `web build`：构建成功（vite 产物输出完成，exit code 0）

## 结果说明

本次改造不改变业务行为，只调整结构职责边界。项目创建、任务创建、AI 执行、命令执行、文件/日志、预览、部署能力保持可用，且后续扩展可直接沿 `pages/hooks/lib/types/components` 规范继续演进。
