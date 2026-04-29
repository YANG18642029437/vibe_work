# Task 中心工作流完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

补齐同项目多任务迭代能力：前端支持创建后续 task、切换当前 task，并保证执行链路绑定当前选中 task。

## 完成内容

1. web API client 新增 `createProjectTask(projectId, { title, prompt })`。
2. 任务中心新增“创建任务”表单：
   - `任务标题`
   - `任务需求`
3. 任务列表改为可点击切换，新增当前任务高亮状态。
4. 执行面板新增“当前任务：<title>”提示。
5. `AI 执行` / `运行任务` / 预览/部署/文件/日志链路统一读取当前选中 task。
6. 创建后续 task 后自动选中新 task，并重置执行输出、日志、文件、预览、部署等跨 task 视图状态。

## 关键文件

- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `docs/superpowers/specs/2026-04-28-task-center-workflow-design.md`
- `docs/superpowers/plans/2026-04-28-task-center-workflow.md`

## TDD 记录

### 红测

1. `api.test.ts` 新增 `createProjectTask` 测试，初次失败：
   - `createProjectTask is not a function`
2. `App.test.tsx` 新增“创建后续 task 并按选中 task 执行 AI”测试，初次失败：
   - 无 `任务标题` / `任务需求` / `创建任务` 交互入口

### 绿测

实现后复跑：

```bash
pnpm --filter @vibe-work/web test
```

结果：`Test Files 2 passed`、`Tests 9 passed`。

## 全量验证

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0
- `control-plane`：`tests 46`、`pass 46`、`fail 0`，构建通过
- `web`：`tests 9`、`pass 9`、`fail 0`，构建通过
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## 页面可用性验证

本阶段为前端交互增强，已通过 React Testing Library 覆盖任务中心关键路径（创建 task、切换 task、按选中 task 执行）。  
Browser Use IAB 本轮未单独启用，采用前端测试 + 构建作为等价可用性验证。

## Sandbox/Docker/K8s 说明

本阶段未修改 runtime-agent、control-plane sandbox 调度逻辑或 K8s 执行链路，因此不新增 Docker/K8s smoke；沿用上一阶段已通过的执行链路验证记录。

## 下一步建议

1. 在任务中心补充任务筛选（`pending/running/succeeded/failed`）。
2. 支持 task 级“复制为新任务”与“从历史摘要再执行”入口。
3. 结合 AI 对话面板，把“创建任务”改造成对话驱动的任务生成流。
