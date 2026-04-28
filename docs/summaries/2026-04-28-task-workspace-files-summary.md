# Task 工作区文件视图完成总结

日期：2026-04-28

## 本阶段目标

在已有 Project/Task 工作台基础上，补齐 task 级工作区文件视图闭环：

1. `control-plane` 提供 task 级 files list/read API。
2. `apps/web` 在任务执行后展示文件列表和文件内容。
3. 通过单元测试、构建测试和 Docker/K8s smoke 验证完整链路。

## 实现结果

### 1) control-plane：新增 task 文件 API

- `GET /tasks/:id/files/list?path=.`
- `GET /tasks/:id/files/read?path=<file>`

实现要点：

- 通过 task 的 `sandboxId` 解析 sandbox，再转发 runtime-agent `/files/list`、`/files/read`。
- 新增 task+sandbox 解析复用逻辑，统一处理：
  - `TASK_NOT_FOUND` (404)
  - `TASK_SANDBOX_NOT_BOUND` (409)
  - `SANDBOX_NOT_FOUND` (404)
- `/tasks/:id/logs` 复用同一解析逻辑，减少重复分支。

### 2) web：新增文件列表与文件内容区域

- 新增 API client：
  - `listTaskFiles(taskId, path = ".")`
  - `readTaskFile(taskId, path)`
- 任务执行成功且绑定 sandbox 后：
  - 自动读取文件列表
  - 自动打开第一个普通文件
- 文件面板支持点击文件切换内容，目录项只展示不读取。

### 3) 测试补充

- `apps/control-plane/src/project-task-api.test.ts`：
  - `GET /tasks/:id/files/list reads workspace files for bound sandbox`
  - `GET /tasks/:id/files/read reads workspace file content for bound sandbox`
  - `GET /tasks/:id/files/list rejects task without sandbox`
- `apps/web/src/api.test.ts`：
  - task files list/read API client 用例
- `apps/web/src/App.test.tsx`：
  - 任务执行后文件列表和文件内容展示用例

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

结果：全部 exit code 0。

## Docker/K8s smoke（task files 链路）

执行：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
cd ../..
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后通过 HTTP 执行：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`（生成 `README.md`、`src/smoke.ts`）
4. `GET /tasks/:id/files/list?path=.`
5. `GET /tasks/:id/files/list?path=src`
6. `GET /tasks/:id/files/read?path=README.md`
7. `DELETE /sandboxes/:sandboxId`

关键结果：

- `runExitCode = 0`
- root 文件：`README.md`、`src`
- `src` 文件：`smoke.ts`
- `README.md` 内容：`hello-file`
- sandbox 删除成功

## 本阶段结论

本阶段已完成 task 工作区文件视图闭环：后端 task files API、前端文件面板、自动读取与交互、测试与 Docker/K8s smoke 均通过。下一阶段可进入文件编辑、预览联动或部署入口打通。
