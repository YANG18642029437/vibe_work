# Task AI 自然语言执行入口完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

新增 task 级 AI 执行入口，让用户通过自然语言触发 sandbox 执行，并在前端可见 AI 规划与执行结果。

## 完成内容

1. control-plane 新增 `POST /tasks/:id/ai-run`：
   - 支持 `prompt`（可选，缺省回退 task.prompt）。
   - 内置 rule-based planner：`html_scaffold` / `ts_scaffold` / `readme_seed`。
   - 复用现有 task 执行链路并返回 `planning + execution`。
2. web 新增 AI 入口能力：
   - `runTaskWithAi` API client。
   - “AI 输入 + AI 执行”交互入口。
   - 规划信息展示（strategy / prompt / command）。
   - 执行后自动刷新 logs 与 workspace 文件。
3. 前端结构同步升级为 React + shadcn：
   - 引入 Tailwind v4 与 `components.json`。
   - 页面改为 `Card/Button/Input/Textarea/Badge/Separator` 组合式结构。
   - 迁移到 `src/index.css` 主题入口并移除旧 `styles.css`。

## 关键文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `apps/web/src/index.css`
- `apps/web/src/components/ui/*`
- `apps/web/src/lib/utils.ts`
- `apps/web/components.json`

## TDD 记录

后端先新增红测：

- `POST /tasks/:id/ai-run plans html scaffold command from prompt`
- `POST /tasks/:id/ai-run falls back to task prompt`
- `POST /tasks/:id/ai-run returns INVALID_REQUEST when prompt missing`

前端先新增红测：

- `api.test.ts` 覆盖 `runTaskWithAi`
- `App.test.tsx` 覆盖点击“AI 执行”后展示 planning 与文件刷新

随后实现并修复 shadcn 重构引入的 heading 语义问题（`CardTitle` 默认非 heading），最终全部转绿。

## 验证记录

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
- `control-plane test`：`tests 44`、`pass 44`、`fail 0`
- `control-plane build`：exit code 0
- `web test`：`Test Files 2 passed`、`Tests 7 passed`
- `web build`：exit code 0
- `runtime-agent go test`：`ok vibe.work/runtime-agent (cached)`

## Docker/K8s smoke

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8340 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后执行 HTTP 链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`
4. `GET /tasks/:id/files/read?path=index.html`
5. `DELETE /sandboxes/:sandboxId`

关键输出：

```json
{
  "projectId": "project_b31ab6e58414",
  "taskId": "task_e8fa988bf59d",
  "sandboxId": "c484bd0d",
  "planningStrategy": "html_scaffold",
  "executionExitCode": 0,
  "filePath": "/workspace/index.html",
  "fileHasAiMarker": true,
  "deleteSuccess": true
}
```

说明：本轮在可用工具集中未检索到 Browser Use 可调用接口，页面可用性采用等价验证（前端测试 + 前端构建 + Docker/K8s 执行链路 smoke）。

## 下一步建议

1. 在 `ai-run` 结果中增加 plan/summary/commit 自动写回策略，减少人工补充。
2. 增加可选择“先预览规划再执行”的交互模式，支持用户确认命令。
3. 为 AI planner 增加更细粒度模板（多文件脚手架、静态资源目录等）。
