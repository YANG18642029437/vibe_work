# Web 文件拆分规范对齐（参考 skill-hub-admin）设计

日期：2026-04-29

## 背景

用户要求 `apps/web` 的前端文件拆分与开发规范对齐参考项目：

- `/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub/skill-hub-admin`

当前 `apps/web` 虽已完成 shadcn 化，但仍存在单文件状态编排偏重的问题（`App.tsx` 业务状态与副作用较集中），不利于后续长期迭代和多人协作。

## 目标

1. 将工作台页面按 `pages/hooks/lib/types/components` 分层，降低单文件复杂度。
2. 让 `App.tsx` 仅保留入口职责，业务状态下沉到 `hooks`。
3. 统一 API、常量、格式化函数与类型归档，形成可复用的开发规范。
4. 保持已有业务能力不变：项目创建、任务创建、AI 执行、命令执行、文件/日志、预览、部署。

## 非目标

1. 本阶段不新增路由系统和多页面导航改造。
2. 不调整 control-plane API 协议和后端行为。
3. 不引入新的状态管理库（Redux/Zustand）。

## 方案

### 1）目录分层

- `src/pages/WorkbenchPage.tsx`：页面编排层（布局 + 组件拼装）。
- `src/hooks/use-workbench-page.ts`：工作台状态与副作用编排层。
- `src/lib/workbench/api.ts`：工作台 API 访问层。
- `src/lib/workbench/constants.ts`：状态/标签常量层。
- `src/lib/workbench/formatters.ts`：格式化工具层。
- `src/types/workbench.ts`：领域类型层。

### 2）主入口收敛

- `src/App.tsx` 仅渲染 `WorkbenchPage`，不再直接承载复杂业务状态。

### 3）规范文档落地

- 新增 `apps/web/README.md`，明确参考来源、目录分层和开发约束。

## 风险与应对

1. **风险：重构后导入路径遗漏导致构建失败。**  
   应对：统一替换引用并执行 `pnpm --filter @vibe-work/web test/build`。
2. **风险：异步状态迁移导致行为回归。**  
   应对：保持原有业务流程与状态机不变，仅做文件归位和职责拆分。

## 验收标准

1. `App.tsx` 退化为入口壳，核心编排在 `hooks` 中。
2. API、常量、格式化、类型按分层目录归位。
3. 现有测试与构建通过。
4. 设计/计划/总结与索引文档完整留痕。
