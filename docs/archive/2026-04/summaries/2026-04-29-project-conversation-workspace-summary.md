# 项目对话式工作台结构重构完成总结

日期：2026-04-29
分支：`codex/coze-mvp-foundation`

## 目标

把 `apps/web` 的主体验从“任务式功能堆叠”推进为 Coze 式项目对话工作台：项目侧边栏承载项目/后台任务流水，主区域聚焦项目内对话、工作区文件和运行面板联动。

## 完成内容

1. `WorkbenchPage`
   - 页面布局改为“项目侧边栏 + 项目工作台主区域”。
   - 项目侧边栏包含项目列表、项目创建和后台任务流水。

2. `ProjectTaskRail`
   - 新增后台任务流水组件。
   - 承接后续 task 创建、task 切换、状态与验证 badge。
   - UI 文案明确任务中心是后台执行记录，不再作为主交互入口。

3. `ProjectWorkbenchPanel`
   - 从大组件收敛为组合组件。
   - 只负责把 props 分发给对话、文件、运行三个工作台子区域。

4. `ProjectConversationPanel`
   - 新增项目对话主区域。
   - 展示项目名、当前 task、状态、验证状态、sandbox 状态。
   - 展示 conversation messages、AI planning strategy/steps/command。
   - 底部保留 `AI 生成计划`、`确认并执行计划`、`AI 执行`、`运行任务`。

5. `ProjectFileExplorer`
   - 新增常驻工作区文件区域。
   - 支持文件列表、选中文件、文件内容展示。

6. `ProjectRuntimePanel`
   - 新增右侧运行面板。
   - 通过 shadcn `Tabs` 拆分 `预览`、`部署`、`输出`、`日志`。
   - 保留部署审计快照、部署历史、stdout/stderr、runtime logs。

7. shadcn
   - 通过 `pnpm exec shadcn add tabs` 新增 `apps/web/src/components/ui/tabs.tsx`。

8. 测试
   - 新增结构断言，覆盖 `项目对话`、`工作区文件`、`运行面板` 和 `后台任务流水`。
   - 先观察到失败，再完成实现并转绿。

9. 代码审查修复
   - 删除对话输入区中没有实际行为的占位按钮，避免出现“可点击但无效果”的假操作。
   - `预览` / `部署` 顶部动作会同步切换到对应运行面板 tab，用户触发后可立即看到结果。
   - 新增回归断言，覆盖占位按钮不存在、部署后 `部署` tab 被选中。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：

1. RED 验证：新增结构测试先失败，失败点为找不到 `项目对话` region。
2. Review RED 验证：新增审查回归断言先失败，失败点为占位按钮仍存在、部署后 tab 未切换。
3. Focused test：`src/App.test.tsx` 通过，`4 tests`。
4. Full web test：`Test Files 2 passed`、`Tests 12 passed`。
5. Web build：`tsc -p tsconfig.json && vite build` 通过。
6. `git diff --check` 通过。

## Browser Use 验证

启动本地 Vite：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web dev -- --host 127.0.0.1
```

打开：

```text
http://localhost:5173/
```

验证结果：

1. 页面可见项目侧边栏。
2. 页面可见 `项目对话`。
3. 页面可见 `工作区文件`。
4. 页面可见 `运行面板`。
5. 运行面板包含 `预览`、`部署`、`输出`、`日志` tabs。
6. 未观察到首屏明显重叠或空白。

说明：验证后已停止本地 Vite 进程。

## 影响范围

1. 仅改前端 UI 结构和文档。
2. 不改后端 API。
3. 不改 `useWorkbenchPage` 核心状态机。
4. 不改 Java control-plane、pi-agent、runtime-agent。

## 下一步建议

1. 将 `conversationMessages.kind` 从 `prompt/plan/command/result` 逐步扩展为更接近 Coze 的事件类型：`assistant_thought`、`file_read_event`、`planning_result`、`runtime_output`、`test_result`、`deployment_event`。
2. 后续补 project-level conversation API，使自然语言输入不再绑定单个 task。
3. 增加运行面板中终端输入能力，与 sandbox exec API 联动。
