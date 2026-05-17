# Skill Center Smoke

本文用于本地验证 Skill Center 第一版链路：control-plane catalog、agent-dialog 可用列表、安装解压、`.skills/index.yml` 和 workspace system prompt。

## 启动服务

终端 A：

```bash
./deploy/local-fake/start-control-plane.sh
```

终端 B：

```bash
./deploy/local-fake/start-agent-dialog.sh
```

终端 C：

```bash
./deploy/local-fake/start-web.sh
```

## 准备会话

在 Web 打开项目工作台，或直接调用 agent-dialog 创建 fake 会话：

```bash
mkdir -p /tmp/vibe-work-skill-smoke/workspace /tmp/vibe-work-skill-smoke/.agent-state

curl -s -X POST http://127.0.0.1:8787/v1/sessions \
  -H 'content-type: application/json' \
  -d '{
    "projectId":"project_skill_smoke",
    "agentSessionId":"as_skill_smoke",
    "provider":"fake",
    "runnerMode":"fake",
    "workspacePath":"/tmp/vibe-work-skill-smoke/workspace",
    "stateRoot":"/tmp/vibe-work-skill-smoke/.agent-state",
    "defaults":{"model":"default","permissionMode":"acceptEdits","thinkingEnabled":true}
  }'
```

从返回 JSON 中取 `agentDialogSessionId`，下文记为 `<sessionId>`。Web 路径也可以从 Network 面板的 `POST /v1/sessions` 响应中取得。

## 验证 catalog

control-plane 内部 catalog：

```bash
curl -s http://127.0.0.1:8080/agent-dialog/skills
```

agent-dialog 给 Web 的列表：

```bash
curl -s 'http://127.0.0.1:8787/v1/skills?sessionId=<sessionId>'
```

若本地还没有配置 control-plane base URL，预期返回 `source=unconfigured` 和空 `skills`，Web 应显示空态而不是报错。

## 安装 Skill

先确保 control-plane 中已有已发布 Skill 与 active artifact。然后调用：

```bash
curl -s -X POST 'http://127.0.0.1:8787/v1/sessions/<sessionId>/skills/project-memory-manager/install' \
  -H 'content-type: application/json' \
  -d '{}'
```

安装完成后检查本地文件。若使用上面的 fake 会话：

```bash
test -d /tmp/vibe-work-skill-smoke/workspace/.skills/project-memory-manager
test -f /tmp/vibe-work-skill-smoke/workspace/.skills/index.yml
test -f /tmp/vibe-work-skill-smoke/.agent-state/skills/registry.lock.json
test -f /tmp/vibe-work-skill-smoke/.agent-state/agent-instructions/workspace-system-prompt.md
```

若使用 Web 真实项目工作台，请把路径替换为该 session 创建响应中的 `workspacePath` 和 `stateRoot`。

## Web 验收

1. 打开项目工作台。
2. 点击输入框工具栏里的“技能”按钮。
3. 弹窗应展示来源筛选、分类筛选、Skill 列表、版本和安装状态。
4. 已安装 Skill 显示“已添加”且按钮不可点。
5. 有更新的 Skill 显示“可更新”且按钮可点。

## 常见问题

- `source=unconfigured`：agent-dialog 未配置 `CONTROL_PLANE_BASE_URL`。
- 安装返回 `control_plane_skill_install_failed`：检查 control-plane 是否有对应 published 版本和 active artifact。
- `.skills/index.yml` 缺失：检查安装接口是否成功返回，以及 workspacePath 是否是当前会话路径。
- runtime config 同步状态为 `disabled`：本地未配置 `CONTROL_PLANE_CALLBACK_URL` 或 `CONTROL_PLANE_CALLBACK_TOKEN`，不影响本地文件安装。
