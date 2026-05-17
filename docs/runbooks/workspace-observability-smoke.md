# Workspace Observability Smoke

日期：2026-05-11  
状态：当前事实

## 前置条件

启动 `agent-dialog`、`control-plane` 和 `web`：

```bash
./deploy/local-fake/start-agent-dialog.sh
bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
./deploy/local-fake/start-web.sh
```

## API 验收

1. 创建或恢复一个项目 session。
2. 在 workspace 内创建 git repo，修改、新增、删除文件。
3. 调用：

```bash
curl -s http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/workspace/git/status
curl -s http://127.0.0.1:8787/v1/sessions/<agentDialogSessionId>/workspace/changes
```

预期：

- git repo 返回 `git.isRepo=true`。
- 修改文件返回 `status=modified`。
- 新文件返回 `status=untracked`。
- `.git`、`.agent-state`、`node_modules` 不出现在 `files` 或 `changes`。

## Web 验收

1. 打开 `http://127.0.0.1:5173`。
2. 进入项目工作台。
3. 让 agent 修改或创建一个文件。
4. 文件面板应显示“最近变更”。
5. 点击仍存在的 changed file，应在 preview 文件 tab 打开内容。
6. 刷新页面后，最近变更仍从 `/workspace/changes` 恢复。
