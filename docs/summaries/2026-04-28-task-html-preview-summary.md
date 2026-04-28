# Task HTML 预览入口完成总结

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`

## 目标

为 Coze Code 风格工作台补齐最小预览闭环：任务在 sandbox 中生成 `index.html` 后，用户可以在前端点击“预览”，由 control-plane 读取 task 绑定 sandbox 的 HTML 文件并在页面 iframe 中展示。

## 完成内容

1. control-plane 新增 `GET /tasks/:id/preview`。
2. 默认预览入口为 `index.html`，也支持通过 `path` 查询参数指定入口文件。
3. task 未绑定 sandbox 时返回 `TASK_SANDBOX_NOT_BOUND`。
4. runtime-agent 返回 `FILE_NOT_FOUND` 时转换为 `preview.status = "missing"`，页面显示空状态。
5. `apps/web` 新增 `readTaskPreview` API client 与 `TaskPreviewResult` 类型。
6. 工作台“预览”按钮从占位状态变为真实可点击状态：有 sandbox 的任务可读取 HTML 并渲染到 iframe。
7. 切换项目、创建项目、重新运行任务时会重置旧预览，避免跨任务残留。

## 修改文件

- `apps/control-plane/src/server.ts`
- `apps/control-plane/src/project-task-api.test.ts`
- `apps/web/src/types.ts`
- `apps/web/src/api.ts`
- `apps/web/src/api.test.ts`
- `apps/web/src/App.tsx`
- `apps/web/src/App.test.tsx`
- `apps/web/src/styles.css`
- `docs/superpowers/specs/2026-04-28-task-html-preview-design.md`
- `docs/superpowers/plans/2026-04-28-task-html-preview.md`
- `docs/summaries/2026-04-28-task-html-preview-summary.md`

## TDD 记录

### control-plane 红测

先新增以下测试：

- `GET /tasks/:id/preview reads index html for bound sandbox`
- `GET /tasks/:id/preview returns missing status when index html is absent`
- `GET /tasks/:id/preview rejects task without sandbox`

首次运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：因 `/tasks/:id/preview` 尚未实现，出现预期失败。

### web 红测

先新增 API client 与页面交互测试：

- `reads task html preview through the API proxy`
- 运行 task 后点击“预览”，页面出现 `title="任务预览"` iframe，`srcdoc` 包含预览 HTML。

首次运行：

```bash
pnpm --filter @vibe-work/web test
```

结果：因 `readTaskPreview` 与 iframe 入口尚未实现，出现预期失败。

## 验证记录

```bash
git diff --check
```

结果：exit code 0。

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 33`、`pass 33`、`fail 0`。

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 成功。

```bash
pnpm --filter @vibe-work/web test
```

结果：exit code 0，`Test Files 2 passed`、`Tests 5 passed`。

```bash
pnpm --filter @vibe-work/web build
```

结果：exit code 0，`tsc -p tsconfig.json && vite build` 成功。

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

## Docker/K8s smoke

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

结果：exit code 0，镜像 `vibe-work-runtime-agent:local` 构建成功。

启动 control-plane：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后通过 HTTP 执行：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/run-command`，在 sandbox 中写入 `index.html`
4. `GET /tasks/:id/preview`
5. `DELETE /sandboxes/:sandboxId`

关键结果：

```json
{
  "projectId": "project_4ca0bfc4f7bf",
  "taskId": "task_87a3d0e4e72d",
  "sandboxId": "502a1034",
  "runExitCode": 0,
  "previewStatus": "ready",
  "previewEntryPath": "index.html",
  "markerFound": true
}
```

cleanup：`DELETE /sandboxes/502a1034` 返回 200，sandbox 已删除。

## 页面运行验证

Browser Use IAB 后端本轮未暴露可连接实例，已按 Browser Use skill 的流程尝试初始化并失败，因此采用等价验证：

1. `apps/web` React Testing Library 覆盖点击“预览”后的 iframe `srcdoc`。
2. Vite dev server 可访问。
3. Vite `/api` proxy 可连到 control-plane。

HTTP smoke：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
pnpm --filter @vibe-work/web dev -- --host 127.0.0.1 --port 5174
```

实际 Vite 输出为 `http://localhost:5173/`。验证结果：

```json
{
  "pageStatus": 200,
  "appEntryFound": true,
  "proxyStatus": 200,
  "projectCount": 0
}
```

## 结果

本阶段已完成 task HTML 预览最小闭环。用户现在可以在前端工作台执行任务生成 `index.html`，再点击“预览”查看 sandbox 文件内容。下一阶段建议优先补齐部署入口的本地占位执行记录，或继续增强预览能力（端口代理、静态资源相对路径、预览刷新状态）。
