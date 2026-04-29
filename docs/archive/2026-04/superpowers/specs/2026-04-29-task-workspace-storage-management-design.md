# Task 工作空间存储管理设计文档

日期：2026-04-29

## 背景

当前工作台对 workspace 只提供“文件列表 + 打开读取”，用户无法在项目工作台内直接保存修改或新建文件。  
虽然 runtime-agent 已具备 `/files/write` 能力，但主链路（`/tasks/{id}/*` + Web 项目工作台）尚未暴露写入入口。

用户当前诉求是先把“工作空间存储管理”做起来，因此本阶段先补齐最小闭环：

1. 任务级文件写入 API。
2. 项目工作台文件编辑与保存。
3. 新建文件路径入口（通过写空内容创建文件）。

## 目标

1. Java control-plane 新增 `POST /tasks/{id}/files/write`。
2. Web 文件面板从只读升级为可编辑（`Textarea` + `保存`）。
3. Web 文件面板新增“新建文件路径”入口，支持快速创建新文件。
4. 保存成功后自动刷新文件列表、文件内容和对话事件流。
5. 文档与测试闭环（spec / plan / summary / handover / README 索引）。

## 非目标

1. 本阶段不做版本化快照（workspace 历史版本）。
2. 不做跨 sandbox 长期持久化（对象存储/卷挂载）。
3. 不做目录树递归浏览重构（仍保持当前列表模式）。
4. 不新增文件删除/重命名 API（下一阶段补）。

## 方案设计

## 1) 后端 API 扩展（Task 维度）

在 `ProjectTaskController` 新增：

- `POST /tasks/{id}/files/write`

请求体：

```json
{
  "path": "src/main.ts",
  "content": "console.log('hello')"
}
```

执行链路：

1. 校验 `path` 非空、`content` 非 null。
2. 通过 `taskExecutionBiz.resolveTaskWithSandbox(taskId)` 解析 task 与 sandbox。
3. 调用 runtime-agent `/files/write`。
4. 回写对话事件（写入动作与结果），保持事件流可追踪。
5. 返回 `task`、`sandbox`、`file` 写入结果。

## 2) 前端工作台文件编辑能力

在 `ProjectFileExplorer` 增强：

1. 文件内容区域从 `pre` 改为可编辑 `Textarea`。
2. 新增 `保存` 按钮。
3. 新增“新建文件路径”输入 + 创建按钮。
4. 保留文件列表点击打开行为。

在 `useWorkbenchPage` 新增：

1. `saveWorkspaceFile(taskId, path, content)`。
2. 保存后执行：
   - 刷新文件列表
   - 重新读取目标文件
   - 刷新 task conversation（写入事件可见）
3. 创建文件时默认写空字符串，并聚焦到编辑区继续编辑。

## 3) 事件流记录

写入行为追加两个事件（复用现有 kind，避免本阶段改枚举）：

1. `runtime_command`：`write_file path=...`
2. `runtime_output`：`path=... | written=true`

这样能直接在左侧对话流看到“写入动作 -> 写入结果”。

## 测试策略

## Java

在 `ProjectTaskControllerTest` 增加：

1. `writeTaskFile` 调用 runtime `/files/write`。
2. 断言对话事件写入被调用（`runtime_command` / `runtime_output`）。

## Web

在 `api.test.ts` 增加：

1. `writeTaskFile` client 请求路径与 body 断言。

在 `App.test.tsx` 增加：

1. 打开文件后修改内容并点击保存，断言调用 `POST /api/tasks/{id}/files/write`。
2. 新建文件路径后点击创建，断言写入请求触发。

## 构建与回归

- `pnpm --filter @vibe-work/web test`
- `pnpm --filter @vibe-work/web build`
- `pnpm run test:control-plane-java`
- `pnpm run build:control-plane-java`
- `git diff --check`

## 验收标准

1. 用户能在项目工作台直接修改已打开文件并保存。
2. 用户能输入路径创建新文件并继续编辑。
3. 后端 task 维度暴露写入 API，不需要绕到 sandbox 原始 API。
4. 保存后文件列表/内容与对话事件同步更新。
