# Task AI 先规划后执行入口完成总结

日期：2026-04-29  
分支：`codex/coze-mvp-foundation`

## 目标

补齐“先规划、后执行”能力：新增 `ai-plan` 接口和前端“AI 生成计划”按钮，允许用户先看 planning，再决定是否执行。

## 完成内容

1. TypeScript control-plane 新增 `POST /tasks/:id/ai-plan`：
   - 支持请求 prompt 或回退 task.prompt；
   - 写入 task 对话时间线 `prompt/plan`；
   - 返回 `{ task, planning }`；
   - 不创建 sandbox、不执行 runtime 命令。
2. Java control-plane 新增 `POST /tasks/{id}/ai-plan`，并统一 `ai-run`/`ai-plan` 的 prompt 解析与 planning 输出映射。
3. Web 工作台新增“AI 生成计划”操作：
   - 新增 `runTaskWithAiPlan` API；
   - 新增 `planSelectedTaskWithAi`；
   - 生成计划后回填 command，刷新对话时间线；
   - 保留“AI 执行”能力，形成“先看计划 -> 再执行”双路径。

## 关键文件

- `apps/control-plane/src/routes/task-routes.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/control-plane/README.md`
- `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectTaskController.java`
- `apps/web/src/types/workbench.ts`
- `apps/web/src/lib/workbench/api.ts`
- `apps/web/src/hooks/use-workbench-page.ts`
- `apps/web/src/components/workbench/project-workbench-panel.tsx`
- `apps/web/src/pages/WorkbenchPage.tsx`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.test.tsx`

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane build
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am test'
bash ./scripts/with-env.sh bash -lc 'cd apps/control-plane-java && mvn -pl control-plane-app -am -DskipTests package'
```

结果：

1. `control-plane test`：`tests 50`、`pass 50`、`fail 0`。
2. `control-plane build`：通过。
3. `web test`：`Test Files 2 passed`、`Tests 12 passed`。
4. `web build`：通过。
5. Java（JDK 21）`mvn test`：`Tests run: 2, Failures: 0, Errors: 0, Skipped: 0`。
6. Java（JDK 21）`mvn -DskipTests package`：通过。

## 说明

本阶段变更未修改 sandbox 创建、runtime 调用、k8s 适配逻辑；`ai-plan` 本身是“只规划不执行”入口，因此未新增 Docker/K8s smoke 用例。后续如调整 `ai-run` 执行链路或 sandbox 参数处理，再补充对应 Docker/K8s smoke。

## 下一步建议

1. 在前端增加“接受该计划并执行”快捷动作，减少手动点击路径。
2. 将 `ai-plan` 结果关联 planPath/summaryPath 的模板产物，强化阶段文档追踪。
3. 为 Java control-plane 增加 controller 层测试，覆盖 `ai-plan` 接口级行为。
