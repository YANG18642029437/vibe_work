# Java 控制面迁移设计（参考 skills-hub-backend 拆包）

日期：2026-04-29

## 背景

当前 `vibe_work` control-plane 使用 TypeScript/Fastify，功能已覆盖项目管理、任务执行、日志/文件/预览、部署占位和对话时间线。  
用户要求后端迁移为 Java，并明确要求拆包逻辑参考：

- `/Users/yangyongxiang/Desktop/code/my_workspace/skills_hub/skills-hub-backend`

同时要求使用本机 Docker 的 PostgreSQL；Redis 仅在需要时引入。

## 目标

1. 新增 Java 版本 control-plane（Spring Boot），并完成核心 API 的可运行迁移。
2. 拆包方式对齐 `skills-hub-backend` 的职责分层思路。
3. 数据落 PostgreSQL（非内存账本）。
4. 保持与现有前端 API 协议兼容（字段与路径尽量不变）。
5. 保留 runtime-agent（Go）与 K8s sandbox 链路。

## 非目标

1. 本阶段不移除 TypeScript control-plane（先并行运行，降低回归风险）。
2. 不引入鉴权、多租户、复杂工作流引擎。
3. Redis 非强制；若无明确性能瓶颈，本阶段不启用。

## 拆包策略（对齐 skills-hub 思路）

参考 `skills_hub_admin` / `skills_hub_common` 的风格，Java 工程采用“分层 + 领域分组”：

- `config`：配置与基础设施装配
- `controller`：HTTP 路由层
- `biz`：编排层（跨 service 的流程编排，如 run-command/ai-run）
- `service` / `service.impl`：领域服务接口与实现
- `repository`：持久化访问（JPA Repository）
- `domain.entity`：实体
- `domain.enums`：枚举
- `dto`：请求对象
- `vo`：响应对象
- `exception`：业务异常和全局错误处理
- `k8s`：sandbox 管理与 runtime 代理调用
- `support`：ID 生成、planning 等工具逻辑

## 数据存储设计（PostgreSQL）

采用 Flyway 管理 schema，新增表：

1. `vw_projects`
2. `vw_tasks`
3. `vw_sandboxes`
4. `vw_deployments`
5. `vw_task_conversations`

关键约束：

- `vw_tasks.project_id` 外键指向 `vw_projects.project_id`
- `vw_deployments.task_id` 外键指向 `vw_tasks.task_id`
- `vw_task_conversations.task_id` 外键指向 `vw_tasks.task_id`
- 常用查询索引：`task_id`、`project_id`、`created_at`

## API 迁移范围

本阶段迁移以下路径（与现有协议保持一致）：

- `GET /healthz`
- `POST /projects`
- `GET /projects`
- `GET /projects/{id}`
- `POST /projects/{id}/tasks`
- `GET /projects/{id}/tasks`
- `GET /tasks/{id}`
- `PATCH /tasks/{id}`
- `POST /tasks/{id}/run-command`
- `POST /tasks/{id}/ai-run`
- `GET /tasks/{id}/files/list`
- `GET /tasks/{id}/files/read`
- `GET /tasks/{id}/logs`
- `GET /tasks/{id}/preview`
- `POST /tasks/{id}/deploy`
- `GET /tasks/{id}/deployments`
- `GET /tasks/{id}/deployments/latest`
- `GET /tasks/{id}/deployments/{deploymentId}`
- `GET /tasks/{id}/conversations`
- `POST /sandboxes`
- `GET /sandboxes/{id}`
- `DELETE /sandboxes/{id}`
- `POST /sandboxes/{id}/files/write`
- `GET /sandboxes/{id}/files/read`
- `GET /sandboxes/{id}/files/list`
- `POST /sandboxes/{id}/exec`
- `GET /sandboxes/{id}/logs`

## K8s 与 runtime-agent 链路

Java 版本保留原有模式：

1. 创建 Pod + Service
2. 通过 kube-apiserver proxy 转发到 runtime-agent
3. 按 `ttlSeconds` 记录 sandbox 生命周期并支持删除

说明：

- 若 Java 官方 K8s client 某些 proxy 方法在本地环境兼容性不足，允许阶段内回退到 `kubectl proxy`/HTTP 兼容调用，但必须在总结文档中记录。

## 错误模型

维持统一错误输出：

```json
{
  "error": {
    "code": "TASK_NOT_FOUND",
    "message": "task xxx does not exist"
  }
}
```

HTTP status 与既有 TS 版本对齐（400/404/409/500/503/504）。

## Redis 策略

本阶段默认不启用 Redis。理由：

1. 当前读写规模可由 PostgreSQL + 进程内执行满足。
2. 先保证迁移正确性和接口兼容性。

后续若引入 Redis，优先用于：

- 任务运行态短期缓存
- 幂等锁（防并发重复执行）
- 对话流分页热点缓存

## 验收标准

1. Java control-plane 能在本机启动并连通 PostgreSQL。
2. 前端关键路径 API（项目创建、AI 执行、文件、日志、预览、部署、对话）可用。
3. 单元测试 + 构建通过。
4. Docker/K8s smoke 至少覆盖：`ai-run -> conversations -> files/read -> logs -> delete sandbox`。
5. 文档闭环完成：设计、plan、summary、handover、README 索引。
