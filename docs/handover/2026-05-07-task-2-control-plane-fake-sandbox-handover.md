# Task 2 Handover：control-plane fake sandbox API

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 当前可验收流程

终端 A 启动 agent-dialog：

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

终端 B 启动 control-plane：

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

本地 Java 默认使用 JDK 21：

```text
/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home
```

`control-plane-agent-session` 当前包结构：

```text
session.application           # 业务编排服务
session.application.command   # 应用命令入参
session.application.dto       # API 视图 DTO
session.client                # agent-dialog 管理 API client contract
session.domain                # project/session/sandbox binding 领域对象
session.repository            # repository contract 和内存实现
```

终端 C 验收：

```bash
curl -s http://127.0.0.1:8080/healthz

PROJECT_JSON=$(curl -s -X POST http://127.0.0.1:8080/projects \
  -H 'content-type: application/json' \
  -d '{"name":"Todo App","description":"demo","provider":"codex"}')

PROJECT_ID=$(node -e 'const data=JSON.parse(process.argv[1]); process.stdout.write(data.projectId)' "$PROJECT_JSON")

curl -s http://127.0.0.1:8080/projects

curl -s -X POST "http://127.0.0.1:8080/projects/$PROJECT_ID/session" \
  -H 'content-type: application/json' \
  -d '{"browserClientId":"browser_demo"}'
```

预期：

- 创建项目后列表中的 `sandboxStatus` 是 `not_started`。
- 创建 session 后返回 `sandbox.sandboxStatus=ready`。
- 创建 session 后返回 `sandbox.agentDialogPublicBaseUrl=http://127.0.0.1:8787`。
- 创建 session 后返回 `runtimeAccess.authMode=none`。
- `agent-dialog` 终端能看到 control-plane 调用了 `POST /v1/sessions`。

## 后续 Task 3/4 对接点

Web 创建项目时调用：

```text
POST /projects
```

Web 进入项目工作台时调用：

```text
POST /projects/{projectId}/session
```

然后 Web 直接使用返回的：

```text
sandbox.agentDialogPublicBaseUrl
session.agentDialogSessionId
browserLease.browserClientId
runtimeAccess.authMode
```

连接 agent-dialog：

```text
GET  {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/events/stream?browserClientId=...
POST {agentDialogPublicBaseUrl}/v1/sessions/{agentDialogSessionId}/messages
```

## 需要继续补齐

- Task 3：Web 项目管理首页和项目工作台静态/Mock。
- Task 4：Web + control-plane + local agent-dialog fake provider 联调。
- 后续持久化：把当前内存 repository 替换或补充为 PostgreSQL/MyBatis-Plus。
- Task 5：把 fake sandbox gateway 替换为 OpenSandbox official JVM SDK 实现。
- 后续文件接口：从 sandbox 文件能力读取真实 workspace。
