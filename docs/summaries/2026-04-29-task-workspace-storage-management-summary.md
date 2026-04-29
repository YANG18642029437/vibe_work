# Task 工作空间存储管理完成总结

日期：2026-04-29

## 目标

补齐工作台 workspace 管理最小闭环：用户在项目工作台内可直接编辑文件、保存修改、创建新文件，且操作走 task 维度主链路 API。

## 完成内容

1. Java control-plane 新增 task 文件写入 API：
   - `POST /tasks/{id}/files/write`
   - 文件：`ProjectTaskController.writeTaskFile`
2. 写入链路行为：
   - 参数校验 `path/content`
   - 解析 task 绑定 sandbox
   - 调 runtime-agent `/files/write`
   - 追加对话事件：
     - `runtime_command`: `write_file path=...`
     - `runtime_output`: `path=... | written=true/false`
3. Web API 客户端新增：
   - `writeTaskFile(taskId, path, content)`
   - `TaskFileWriteResult` 类型
4. 工作台文件面板升级：
   - 文件内容区改为可编辑 `Textarea`
   - 新增 `保存` 按钮
   - 新增“新建文件路径 + 新建”入口
5. Hook 侧能力补齐：
   - `saveWorkspaceFile`
   - `createWorkspaceFile`
   - 写入后自动刷新文件列表、当前文件内容与 conversations
6. 测试补齐：
   - Java `ProjectTaskControllerTest.writeTaskFileCallsRuntimeAndAppendsConversationEvents`
   - Web `api.test.ts` 新增 `writeTaskFile` client 用例
   - Web `App.test.tsx` 新增“编辑并保存 README + 新建 NOTES.md”交互覆盖

## 验证记录

已通过：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
git diff --check
```

## 目前边界

1. 文件仍存储在 sandbox 工作目录（`/workspace`，不可写时 `/tmp/workspace`），sandbox 删除后文件随之删除。
2. 本阶段未实现 workspace 持久化卷、版本快照、删除/重命名能力。

## 后续建议

1. 引入项目级持久化 workspace（PVC 或 hostPath 分层）以跨 sandbox 保留文件。
2. 增加文件删除、重命名、目录创建 API。
3. 为写入链路补充更细粒度事件（diff/patch 级）与冲突保护。
