# Task 2 Summary：control-plane fake sandbox API 闭环

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 完成内容

- 新增 `apps/control-plane` Maven 多模块骨架：
  - `control-plane-common`
  - `control-plane-postgres-mybatis`
  - `control-plane-sandbox-core`
  - `control-plane-opensandbox`
  - `control-plane-agent-session`
  - `control-plane-app`
- 新增 PostgreSQL/Flyway 第一版 migration：`V1__init.sql`。
- 实现本地内存版 project/session/sandbox binding repository，方便 MVP 阶段无数据库启动和验收。
- 实现 fake sandbox gateway：
  - `opensandboxId=fake-sandbox-{projectId}`
  - `sandboxStatus=ready`
  - `agentDialogPublicBaseUrl=http://127.0.0.1:8787`
  - 默认 `expiresAt=now + 1 hour`
- 实现 control-plane 调用 agent-dialog 内部管理 API：
  - `POST {agentDialogBaseUrl}/v1/sessions`
- 实现 HTTP API：
  - `GET /healthz`
  - `POST /projects`
  - `GET /projects`
  - `GET /projects/{projectId}`
  - `POST /projects/{projectId}/session`
  - `GET /projects/{projectId}/session`
  - `GET /projects/{projectId}/files`
  - `GET /projects/{projectId}/files/read`
- 创建项目时只保存项目元数据，不创建 session/sandbox。
- 进入项目工作台调用 `POST /projects/{projectId}/session` 时才创建 fake sandbox 和 agent-dialog session。
- 实现项目级单浏览器租约标记：新的 `browserClientId` 会返回 `replacedPrevious=true`。

## 验证记录

已执行：

```bash
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml test
```

结果：Maven test 通过。

本地 curl 验证已执行：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
bash ./scripts/with-env.sh mvn -q -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

验证返回：

```text
GET /healthz -> {"service":"control-plane","status":"ok"}
POST /projects -> sandboxStatus=not_started
GET /projects -> items[0].sandboxStatus=not_started
POST /projects/{projectId}/session -> sandboxStatus=ready
POST /projects/{projectId}/session -> agentDialogPublicBaseUrl=http://127.0.0.1:8787
POST /projects/{projectId}/session -> runtimeAccess.authMode=none
```

样例 session 响应包含：

```json
{
  "sandbox": {
    "opensandboxId": "fake-sandbox-project_xxx",
    "sandboxStatus": "ready",
    "agentDialogPublicBaseUrl": "http://127.0.0.1:8787"
  },
  "runtimeAccess": {
    "authMode": "none"
  }
}
```

## 和计划的差异

- 设计目标是 Java 21；当前本机默认 `java` 是 17，且 `/usr/libexec/java_home -V` 未发现 macOS 注册的 JDK 21。为了让本阶段可本地验收，Maven 暂时设置 `java.version=17`。后续接入 OpenSandbox official SDK 前再升级到 JDK 21。
- 本阶段虽然新增了 PostgreSQL migration，但运行态先使用内存 repository，不要求本地 PostgreSQL 启动。后续持久化阶段再接 MyBatis-Plus/Flyway。

## 当前限制

- `control-plane-opensandbox` 目前只有 placeholder，真实 OpenSandbox official JVM SDK 在 Task 5 接入。
- 文件接口当前只返回占位结构，不读取真实 sandbox 文件。
- session 状态保存在进程内，control-plane 重启会丢失本地创建的数据。
- `agent-dialog` 必须先在 `http://127.0.0.1:8787` 启动，否则 `POST /projects/{projectId}/session` 会返回 agent-dialog 不可用错误。
