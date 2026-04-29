# vibe_work web

`apps/web` 是 `vibe_work` 的用户前端工作台，采用 React + Vite + TypeScript + shadcn。

本项目的前端文件拆分与开发规范参考：

- `/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub/skill-hub-admin`

## 目录分层规范

```text
src/
  pages/                 # 页面级组装层，只做页面布局和组件拼接
  hooks/                 # 状态与副作用编排（请求、缓存、表单、任务流）
  lib/                   # 无 UI 的通用逻辑（api client / constants / formatters / utils）
  components/
    ui/                  # shadcn 基础组件
    workbench/           # 业务组件（Panel）
  types/                 # 领域类型定义
```

## 开发约束

1. `App.tsx` 仅作为入口壳，不承载业务状态编排。
2. 页面业务状态统一下沉到 `hooks/*`，组件以 props 驱动。
3. API 调用统一放在 `lib/*/api.ts`，禁止在页面和组件中直接写 `fetch`。
4. 领域常量与格式化函数放在 `lib/*/constants.ts`、`lib/*/formatters.ts`。
5. 类型统一放在 `types/*`，避免在组件文件内重复定义接口。
6. 新增 UI 优先使用 shadcn 组件，避免自造重复基础控件。

## 本地开发

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```
