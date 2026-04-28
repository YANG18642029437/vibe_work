# Task 工作区文件视图设计

日期：2026-04-28

## 背景

`apps/web` 已具备项目创建、任务运行入口和日志区域，但用户还不能在页面看到 sandbox workspace 中生成了哪些文件，也不能读取文件内容。Coze Code / Coze Coding 类体验里，文件视图是判断 Agent 是否真正完成工作的核心入口。因此本阶段补齐 task 级文件快照 API，并接入前端工作台。

## 目标

1. 在 control-plane 增加 task 级工作区文件 API：
   - `GET /tasks/:id/files/list?path=.`
   - `GET /tasks/:id/files/read?path=<file>`
2. API 通过 task 的 `sandboxId` 找到 sandbox，再转发到 runtime-agent 的 `/files/list` 和 `/files/read`。
3. `apps/web` 在任务运行成功后自动刷新文件列表，并展示第一个普通文件内容。
4. 页面提供文件列表和文件内容区域，为后续完整编辑器、diff 和预览打基础。

## 非目标

- 不做文件编辑、上传、删除和重命名。
- 不做目录树懒加载之外的复杂资源管理器。
- 不绕过 task 直接暴露 sandbox API 给页面。
- 不新增认证或权限系统。

## API 设计

### GET /tasks/:id/files/list

查询参数：

- `path`：可选，默认 `.`，代表 workspace 根目录。

返回：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "sandbox": { "sandboxId": "sandbox_x" },
  "files": {
    "path": "/workspace",
    "items": [
      { "name": "package.json", "isDir": false, "size": 128, "modTime": "2026-04-28T10:00:00Z" }
    ]
  }
}
```

错误：

- task 不存在：`TASK_NOT_FOUND` / 404。
- task 未绑定 sandbox：`TASK_SANDBOX_NOT_BOUND` / 409。
- sandbox 不存在：`SANDBOX_NOT_FOUND` / 404。

### GET /tasks/:id/files/read

查询参数：

- `path`：必填，代表 workspace 内文件路径。

返回：

```json
{
  "task": { "taskId": "task_x", "sandboxId": "sandbox_x" },
  "sandbox": { "sandboxId": "sandbox_x" },
  "file": {
    "path": "/workspace/package.json",
    "content": "{...}"
  }
}
```

## 前端设计

`apps/web` 在工作台中新增文件区域：

- 任务运行成功后读取 `GET /tasks/:id/files/list?path=.`。
- 如果列表中存在普通文件，自动读取第一个普通文件内容。
- 文件列表显示文件名、目录标识和大小。
- 点击文件名读取对应文件内容。
- 未绑定 sandbox 或暂无文件时显示空状态。

## 验证要求

1. control-plane 先写失败测试，再实现 API。
2. web API client 和页面先写失败测试，再实现文件视图。
3. 运行：
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
4. 本阶段涉及 sandbox 文件读取链路，必须运行 Docker/K8s 级 smoke：创建 task、运行命令生成文件、调用 task files API 读取文件列表和内容、删除 sandbox。

## 成功标准

1. task 级文件 list/read API 可用。
2. 前端任务运行后能展示 workspace 文件列表和文件内容。
3. 所有测试和构建通过。
4. K8s smoke 能证明文件链路端到端可用。
5. README、plan、summary、handover 更新并提交推送。
