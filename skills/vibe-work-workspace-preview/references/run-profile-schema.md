# Run Profile Schema

Run Profile 保存到 `.agent-state/run-profiles/index.json`。

## 必填字段

| 字段 | 说明 |
|---|---|
| `profileId` | 稳定 ID，例如 `web`、`api`。 |
| `name` | 中文展示名。 |
| `type` | `frontend`、`backend`、`docs`、`worker`、`database`、`custom`。 |
| `cwd` | 相对 workspace root 的工作目录。 |
| `installCommand` | 安装依赖命令，可为空。 |
| `startCommand` | 启动命令。 |
| `ports` | 端口列表。 |
| `healthCheck` | 健康检查。 |
| `runMode` | `manual` 或 `long_running`。 |

## 示例

```json
{
  "profileId": "web",
  "name": "Web 前端",
  "type": "frontend",
  "cwd": "apps/web",
  "primaryPreview": true,
  "installCommand": "pnpm install --frozen-lockfile=false",
  "buildCommand": "pnpm build",
  "startCommand": "pnpm dev --host 0.0.0.0 --port 3000",
  "envFilePaths": ["apps/web/.env.local"],
  "env": [],
  "ports": [
    { "containerPort": 3000, "protocol": "http", "preview": true, "path": "/" }
  ],
  "healthCheck": {
    "type": "http",
    "url": "http://127.0.0.1:3000/",
    "expectedStatus": 200,
    "intervalSeconds": 10,
    "failureThreshold": 3
  },
  "dependencies": [],
  "runMode": "manual",
  "autoRestart": false,
  "watchChanges": false,
  "watchScopes": ["apps/web"],
  "watchDebounceSeconds": 2,
  "changeRedeployPolicy": "ask_validate",
  "maxRestartAttempts": 3,
  "failureAction": "ask_ai_repair",
  "aiRepairPolicy": "code_and_config",
  "logRetentionLines": 1000
}
```

## 校验规则

1. `frontend` 和 `docs` 类型至少需要一个 `preview=true` 的 HTTP 端口。
2. `cwd`、`envFilePaths`、`watchScopes` 必须是 workspace 内相对路径。
3. `startCommand` 应显式绑定 `0.0.0.0` 和固定端口，避免容器外无法访问。
4. `env.secret=true` 时只保存脱敏值或引用，不能写入真实密钥。
5. 多 profile 之间存在依赖时，通过 `dependencies` 声明启动顺序。
6. 本地 fake 模式下不得默认使用 Vibe Work 控制台端口，特别是 `5173`、`8080`、`8787`；如检测到端口占用，必须改用空闲端口并同步更新 `ports`、`healthCheck.url` 和 `startCommand`。
7. `stopCommand` 不是进程发现机制；默认停止由 agent-dialog Run Profile 管理器按启动句柄和进程组完成，不要求 AI 调用 `ps`、`pkill` 或 `killall`。
8. Java、Go、Python 等多版本选择应通过 `env` 落地，例如 `JAVA_HOME`、`GOROOT`、`PYENV_VERSION` 或 `PATH`。如果当前环境找不到所需版本，最终摘要必须列出缺少的运行环境。

## 策略字段语义

1. `runMode=long_running`：进入工作台后可以被托管为长期预览服务；`manual`：只在用户或 AI 明确触发时运行。
2. `autoRestart=true`：只在进入工作台时对非 `running` / `starting` 的 long-running profile 做一次 ensure-start；不代表崩溃后持续后台拉起。
3. `watchChanges=true`：只在 AI run 完成后检查该 run 的变更文件；命中后提示或执行一次验证，不监听用户手动文件修改。
4. `watchScopes`：用于区分多项目归属。为空时默认使用 `cwd`；多项目仓库应填项目根目录，例如 `app/snake`、`app/gomoku`。
5. `changeRedeployPolicy=ask_validate` 是 MVP 默认值；不要默认自动重启命中的 profile。
6. `aiRepairPolicy=code_and_config` 表示允许 AI 修复代码和配置；如果 profile 涉及数据库、生产配置或 secret，改用更保守策略并向用户说明。
