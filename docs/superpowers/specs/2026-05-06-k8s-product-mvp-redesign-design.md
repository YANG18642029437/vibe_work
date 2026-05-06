# K8s 产品化 Sandbox MVP 重新设计

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 背景

本分支从最新 `main` 创建。`main` 当前只有 K8s runtime sandbox 初版设计和 Coze Coding 工作台调研，尚未提交实现代码。旧分支 `codex/open-sandbox-replacement` 已经探索过 Java control-plane、Web、pi-agent、OpenSandbox、agent-bridge 和 Codex/Claude provider，但变更面过大，不适合作为新的主线直接合并。

本次重新设计的目标是保留最终产品方向，同时把第一阶段压回可验证的小闭环：用户能创建项目、发起需求、看到 sandbox 执行结果、查看文件/日志/预览入口。底层先使用 K8s 原生 Pod + runtime-agent，不把 OpenSandbox 和长连接 Agent Host 作为前置依赖。

## 设计原则

- 小闭环优先：每个阶段都能独立运行、测试、提交和推送。
- 用户路径优先：不能只实现后端 API，必须同步保留前端可验收入口。
- K8s 原生优先：第一阶段使用 Docker Desktop Kubernetes 验证 Pod 生命周期。
- Java 控制面优先：新实现以 `apps/control-plane-java` 为主，不再新增 TypeScript control-plane。
- pi-agent 独立：模型 provider、prompt、fallback 和规划 API 放在 `apps/pi-agent`，Java 只通过 `PI_AGENT_BASE_URL` 调用。
- 不硬编码密钥：API key、Token 和 provider 配置只走 `.env`、环境变量或 Kubernetes Secret。
- 不照搬旧分支：旧分支只作为参考，重新按阶段挑选必要能力。

## 评估过的路线

### 路线 A：继续 OpenSandbox + agent-bridge 主线

优点是贴近旧分支和 Codex/Claude 长连接目标，后续可以更快接近 Agent Host 体验。缺点是第一阶段需要同时解决 OpenSandbox SDK、容器镜像、bridge provider、SSE、前端 turn 渲染和状态恢复，风险集中，难以保证每个阶段都有稳定验收点。

### 路线 B：回到纯 K8s runtime-agent API demo

优点是最容易跑通容器文件和命令执行。缺点是用户仍只能面对 API 或脚本，不符合 Coze Coding 风格的项目工作台目标，也会让后续前端、项目账本和 AI 入口继续滞后。

### 路线 C：K8s runtime-agent + Java control-plane + 最小 Web 工作台

这是推荐路线。它保留 K8s sandbox 的确定性和可验证性，同时从第一阶段就建立项目、需求入口、文件、日志和预览这些用户可见路径。OpenSandbox、agent-bridge 和 Codex/Claude 长连接放到后续阶段吸收。

## 推荐架构

```text
apps/web
  -> apps/control-plane-java
     -> PostgreSQL / MyBatis-Plus
        -> projects
        -> tasks
        -> sandboxes
        -> task_events
        -> deployments
     -> Kubernetes API
        -> sandbox Pod
           -> apps/runtime-agent
           -> /workspace/projects/<projectId>
  -> apps/pi-agent
```

## 用户主流程

1. 用户进入项目列表。
2. 用户创建项目，填写名称、描述和初始需求。
3. 系统创建 project 和首个 task。
4. 用户进入工作台，看到需求输入区、执行面板、文件面板、日志面板、预览入口和部署占位入口。
5. 用户点击运行，control-plane 创建或复用 sandbox Pod。
6. runtime-agent 在 `/workspace/projects/<projectId>` 中写入文件或执行命令。
7. control-plane 写入 task event，并把执行结果返回前端。
8. 前端刷新文件、日志和预览状态。
9. 用户可以继续追加需求，形成下一条 task 或同一 task 的新执行记录。

## 模块职责

### `apps/runtime-agent`

Go 单二进制，运行在 sandbox Pod 内。第一阶段提供：

- `GET /healthz`
- `POST /files/write`
- `GET /files/read`
- `GET /files/list`
- `POST /exec`
- `GET /logs`

runtime-agent 负责路径约束、命令 timeout、输出截断和执行日志。它不保存项目元数据，也不直接调用 AI provider。

### `apps/control-plane-java`

Java 21 Spring Boot 多模块控制面，第一阶段模块如下：

- `control-plane-app`：启动、Controller、DTO、Biz 聚合。
- `control-plane-common`：配置、异常、HTTP/进程工具和 ID 生成。
- `control-plane-postgres-mybatis`：PostgreSQL、MyBatis-Plus、Flyway migration 和 XML mapper。
- `control-plane-sandbox-core`：sandbox 领域接口和生命周期服务。
- `control-plane-k8s`：Kubernetes API 适配，创建 Pod、查询状态、删除 Pod。
- `control-plane-redis`：预留事件缓存和后续 SSE，第一阶段可以只提供空适配或轻量实现。

控制面保存 project、task、sandbox、task event 和 deployment metadata。复杂查询必须放在 `resources/mapper/*.xml`。

### `apps/web`

React + Vite + shadcn 工作台。第一阶段不是 landing page，而是直接进入可操作界面：

- 项目列表和创建项目。
- 当前项目工作台。
- 自然语言需求输入区。
- 执行输出和日志面板。
- 文件树和文件内容只读查看。
- HTML 预览 iframe 入口。
- 部署占位入口和部署历史列表。

### `apps/pi-agent`

独立 planning 服务。第一阶段提供：

- `GET /healthz`
- `POST /v1/planning/build`
- rule-based fallback
- provider 配置从环境变量读取

Java control-plane 不持有 provider key，只通过 `PI_AGENT_BASE_URL` 请求 planning 结果。第一阶段可以先由 Java fallback 驱动任务命令，pi-agent 接入作为后续可验证阶段。

## 领域模型

### `projects`

表示长期工作区。

- `id`
- `name`
- `description`
- `workspace_key`
- `status`
- `created_at`
- `updated_at`

### `tasks`

表示用户的一次需求或执行目标，不作为底层容器协议。

- `id`
- `project_id`
- `title`
- `prompt`
- `status`
- `last_sandbox_id`
- `created_at`
- `updated_at`

### `sandboxes`

表示 K8s Pod 生命周期和访问元数据。

- `id`
- `project_id`
- `task_id`
- `pod_name`
- `namespace`
- `runtime_base_url`
- `workspace_path`
- `status`
- `ttl_seconds`
- `created_at`
- `updated_at`

### `task_events`

表示用户可见执行时间线。

- `id`
- `task_id`
- `event_type`
- `summary`
- `payload_json`
- `created_at`

### `deployments`

第一阶段是占位记录，用于保留产品入口。

- `id`
- `project_id`
- `task_id`
- `status`
- `source_path`
- `preview_url`
- `deploy_url`
- `logs`
- `created_at`
- `updated_at`

## API 设计

```text
GET    /healthz

POST   /projects
GET    /projects
GET    /projects/{projectId}

POST   /projects/{projectId}/tasks
GET    /projects/{projectId}/tasks
GET    /tasks/{taskId}
POST   /tasks/{taskId}/run

POST   /tasks/{taskId}/commands
GET    /tasks/{taskId}/events
GET    /tasks/{taskId}/logs

GET    /projects/{projectId}/files
GET    /projects/{projectId}/files/read
POST   /projects/{projectId}/files/write

GET    /projects/{projectId}/preview
POST   /projects/{projectId}/deployments
GET    /projects/{projectId}/deployments
```

`POST /tasks/{taskId}/run` 是产品入口，负责把需求转成受控命令或文件操作。`POST /tasks/{taskId}/commands` 是调试入口，允许直接执行命令，但前端默认弱化展示。

## 数据流

### 创建项目

```text
Web
  -> POST /projects
  -> control-plane 写 projects
  -> 返回 project
```

### 运行需求

```text
Web
  -> POST /tasks/{taskId}/run
  -> control-plane 调 pi-agent 或 fallback 得到执行计划
  -> control-plane 创建或复用 sandbox
  -> runtime-agent 写文件 / 执行命令
  -> control-plane 写 task_events
  -> Web 展示输出、文件和日志
```

### 创建 sandbox

```text
control-plane
  -> Kubernetes API 创建 Pod
  -> Pod 启动 runtime-agent
  -> control-plane 轮询 /healthz
  -> 写 sandboxes.status=ready
```

### 预览

第一阶段预览只支持 sandbox 内静态 HTML 或由命令启动的本地端口。control-plane 返回可用入口和提示状态，不承诺生产级代理。

## 错误处理

所有后端错误使用稳定 JSON：

```json
{
  "error": {
    "code": "SANDBOX_READY_TIMEOUT",
    "message": "sandbox runtime-agent did not become ready in time"
  }
}
```

关键错误码：

- `PROJECT_NOT_FOUND`
- `TASK_NOT_FOUND`
- `SANDBOX_CREATE_FAILED`
- `SANDBOX_READY_TIMEOUT`
- `RUNTIME_AGENT_UNAVAILABLE`
- `PATH_OUTSIDE_WORKSPACE`
- `EXEC_TIMEOUT`
- `EXEC_OUTPUT_TRUNCATED`
- `PI_AGENT_UNAVAILABLE`

## 测试与验证

每个实现阶段必须有对应验证：

- runtime-agent：Go 单元测试和本地 HTTP 集成测试。
- Docker：构建 runtime-agent 镜像并运行 `/healthz`。
- K8s：在 Docker Desktop Kubernetes 中创建 sandbox Pod，写文件、执行命令、读日志、删除 Pod。
- Java：Maven 单元测试、Controller 测试、K8s gateway 测试。
- Web：Vitest/Testing Library 验证项目创建、运行按钮、文件/日志/预览状态。
- 端到端：`examples/demo.sh` 或同等脚本跑通项目创建到 sandbox 销毁。

## 非目标

- 第一阶段不实现完整 Web IDE 编辑器。
- 第一阶段不实现多租户、登录、权限审批流。
- 第一阶段不接入 OpenSandbox 官方 SDK。
- 第一阶段不实现 agent-bridge、Codex/Claude 长连接和 turn-based 对话重放。
- 第一阶段不做真实云部署，部署入口只记录占位状态和日志。

## 成功标准

第一版完成时，本机必须能验证：

1. 构建 runtime-agent 镜像。
2. 启动 Java control-plane。
3. 启动 Web 工作台。
4. 创建项目和 task。
5. 创建 sandbox Pod。
6. 写入 `/workspace/projects/<projectId>/index.html`。
7. 执行命令并返回 stdout、stderr、exitCode。
8. Web 展示文件、日志、输出和预览入口。
9. 删除 sandbox Pod。
10. 文档记录测试结果、限制、commit hash 和推送状态。

## 自检

- 本设计没有把旧分支实现直接搬入新主线。
- 推荐路线覆盖用户工作台、后端 API、runtime-agent、K8s 验证和治理闭环。
- provider key 不进入前端和 Java control-plane。
- 涉及复杂 SQL 的约束已经落到 MyBatis XML 规则。
- OpenSandbox 和长连接 Agent Host 被明确放到后续阶段，没有混入第一阶段。
