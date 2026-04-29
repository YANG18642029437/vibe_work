# 用户前端工作台基础壳完成总结

日期：2026-04-28

## 需求

在 `vibe_work` 中落地第一版和用户交互的前端工作台，覆盖项目创建、项目列表、初始任务、任务运行入口、日志区域、预览入口和部署入口，并接入已有 control-plane API。

## 完成内容

- 新增 `@vibe-work/web` workspace package。
- 使用 React + Vite + TypeScript 实现 `apps/web` 单页工作台。
- 新增 API client：
  - `listProjects`
  - `listProjectTasks`
  - `createProjectWithInitialTask`
  - `runTaskCommand`
  - `readTaskLogs`
- 新增页面主路径：
  - 项目列表
  - 项目创建表单
  - 应用类型切换
  - 自然语言需求输入
  - 创建 project 后自动创建初始 task
  - 项目工作台
  - 任务状态和验证状态
  - 命令运行入口
  - stdout / stderr / logs 面板
  - 预览和部署入口
- 新增前端测试：
  - `apps/web/src/api.test.ts`
  - `apps/web/src/App.test.tsx`
- 新增 Vite dev server `/api` proxy 到 `http://127.0.0.1:8337`。
- 更新根 `package.json`：
  - `dev:web`
  - `build:web`
  - `test:web`
- 更新 README、plan 索引、summary 索引和 handover。

## TDD 记录

先写失败测试：

```bash
pnpm --filter @vibe-work/web test
```

结果：exit code 1，`api.test.ts` 因缺少 `./api` 失败，`App.test.tsx` 因缺少 `./App` 失败。

随后实现 API client 和页面。`App.test.tsx` 首次运行时因为测试选择器对重复的项目名称不够精确失败，已改为按工作台 heading 断言。

## 验证记录

前端测试：

```bash
pnpm --filter @vibe-work/web test
```

结果：exit code 0，`Test Files 2 passed`、`Tests 2 passed`。

前端构建：

```bash
pnpm --filter @vibe-work/web build
```

结果：exit code 0，`tsc -p tsconfig.json && vite build` 成功，生成 `dist/index.html`、CSS 和 JS assets。

control-plane 测试：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 27`、`pass 27`、`fail 0`。

control-plane 构建：

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 执行成功。

runtime-agent Go 测试：

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

本地页面验证：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
pnpm --filter @vibe-work/web dev --host 127.0.0.1 --port 5173
```

Browser Use 的 IAB 后端本轮未暴露可连接实例，因此采用等价验证：

1. React Testing Library + jsdom 验证页面提交创建项目主路径。
2. Vite dev server HTTP smoke 验证页面可访问。
3. 通过 Vite `/api` proxy 调用 control-plane，成功创建 project 和 initial task。

HTTP smoke 结果：

```json
{
  "projectName": "前端主路径验证",
  "taskTitle": "生成初始版本",
  "projectsTotal": 1,
  "tasksTotal": 1,
  "proxyWorked": true
}
```

本阶段未修改 runtime-agent 或 K8s sandbox 执行链路，因此不新增 Docker/K8s 级验证。

## 下一步

1. 增加 Task 工作区文件快照 API：按 task 读取绑定 sandbox 的文件列表和文件内容。
2. 将文件视图接入 `apps/web`，让用户在页面查看 sandbox workspace。
3. 增加 preview API 与页面预览入口的真实状态。
4. 增加 deploy API 的本地占位执行记录。
