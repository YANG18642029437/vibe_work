# Session Metadata Smoke

日期：2026-05-11  
状态：当前可执行

## 作用

验证 Session Index / Metadata 能解决项目重启、sandbox 重建和 `agent-dialog` 重启后的历史会话恢复问题。

## 前置服务

```bash
./deploy/local-fake/start-agent-dialog.sh
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
./deploy/local-fake/start-web.sh
```

浏览器打开：

```text
http://127.0.0.1:5173
```

## 验收步骤

1. 创建或打开一个项目，进入项目工作台。
2. 发送一条消息，让 agent 修改 `README.md`。
3. 确认 `<workspacePath>/.agent-state/session-metadata.json` 出现当前 `agentDialogSessionId`。
4. 刷新浏览器页面，确认聊天记录仍显示。
5. 重启 `agent-dialog`，再次打开同一项目，确认旧 transcript 被预加载。
6. 触发 control-plane 重新创建 sandbox，确认请求仍携带旧 `agentDialogSessionId` 并使用 `restore_or_create`。
7. 在 Web 最近会话入口中修改标题、收藏、归档，再刷新页面确认状态保留。

## 预期结果

- 当前会话不会因为 sandbox 重建换成新的空聊天。
- 最近会话列表能展示 title、provider、runnerMode、lastSeenAt。
- archived session 默认不出现在最近会话列表，但 includeArchived 查询可返回。
- metadata 文件不存在时会自动创建。
- metadata 文件损坏不会阻断新 session 创建。

## 常见失败点

| 现象 | 排查方向 |
|---|---|
| 刷新后聊天为空 | 检查 control-plane 是否传旧 `agentDialogSessionId` |
| metadata 文件没有生成 | 检查 `RuntimeStateStore.initialize` 是否调用 metadata store upsert |
| 最近会话列表为空 | 检查 Web 是否请求当前 `agent-dialog` base URL，而不是 control-plane |
| OpenSandbox 重建后历史仍丢失 | 检查 `<workspacePath>/.agent-state` 是否在持久化 volume 内 |
