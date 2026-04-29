# Task HTML 预览入口设计

日期：2026-04-28

## 背景

`apps/web` 已能创建项目、执行任务、查看日志和读取 workspace 文件，但“预览”入口仍是禁用按钮。Coze Code / Coze Coding 类体验里，用户需要快速看到 Agent 生成的页面效果，而不是只看文件内容。因此本阶段补齐一个最小 HTML 预览闭环：后端按 task 读取 sandbox 中的 HTML 入口文件，前端用 iframe 展示。

## 目标

1. 在 control-plane 增加 task 级 HTML 预览 API：
   - `GET /tasks/:id/preview?path=index.html`
2. API 通过 task 的 `sandboxId` 找到 sandbox，再读取 runtime-agent `/files/read` 中的 HTML 文件。
3. `apps/web` 将“预览”按钮改为可交互；任务有 sandbox 后，点击按钮读取预览内容并展示 iframe。
4. 预览缺失时给出可验证状态，不把缺少 `index.html` 误判为系统错误。

## 非目标

- 不做端口代理、dev server 自动启动或 WebSocket 热更新。
- 不做多页面路由、资源重写或跨文件静态资源服务。
- 不做部署发布。
- 不新增认证、多租户或外部域名能力。

## API 设计

### GET /tasks/:id/preview

查询参数：

- `path`：可选，默认 `index.html`。

成功返回：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "sandbox": { "sandboxId": "sandbox_x" },
  "preview": {
    "status": "ready",
    "entryPath": "index.html",
    "contentType": "text/html",
    "html": "<!doctype html><html>...</html>"
  }
}
```

入口文件缺失时返回 200：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "sandbox": { "sandboxId": "sandbox_x" },
  "preview": {
    "status": "missing",
    "entryPath": "index.html",
    "contentType": "text/html",
    "html": ""
  }
}
```

错误：

- task 不存在：`TASK_NOT_FOUND` / 404。
- task 未绑定 sandbox：`TASK_SANDBOX_NOT_BOUND` / 409。
- sandbox 不存在：`SANDBOX_NOT_FOUND` / 404。
- 非 `FILE_NOT_FOUND` 的 runtime-agent 错误继续透传。

## 前端设计

`apps/web` 在工作台中新增预览状态：

- “预览”按钮在选中 task 且该 task 已绑定 sandbox 时可点击。
- 点击后请求 `GET /tasks/:id/preview?path=index.html`。
- `ready` 时用 iframe `srcDoc` 展示 HTML。
- `missing` 或未绑定 sandbox 时展示空状态。
- 切换项目、创建项目或重新运行任务时重置预览，避免显示旧 sandbox 内容。

## 验证要求

1. control-plane 先写失败测试，再实现 API。
2. web API client 和页面先写失败测试，再实现预览入口。
3. 运行：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
4. 本阶段涉及 sandbox 文件读取链路，运行 Docker/K8s smoke：任务生成 `index.html`，调用 task preview API 读取 HTML，删除 sandbox。
5. 涉及前端页面，使用 React Testing Library + jsdom 验证预览 iframe 路径；如 Browser Use 后端可用，再补浏览器页面检查。

## 成功标准

1. task 级 HTML preview API 可用。
2. 前端“预览”入口可点击并显示 HTML 内容。
3. 缺少入口文件时返回明确 missing 状态。
4. 所有测试和构建通过。
5. Docker/K8s smoke 证明 task preview 链路可用。
6. README、plan、summary、handover 更新并提交推送。
