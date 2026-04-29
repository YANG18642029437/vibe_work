# 前后端模块拆分设计（control-plane + web）

日期：2026-04-28

## 背景

当前 `apps/control-plane/src/server.ts` 与 `apps/web/src/App.tsx` 行数过大，路由、状态、视图和领域逻辑集中在单文件，已经影响：

1. 后续功能迭代速度（改动范围大、冲突概率高）。
2. 代码可读性与接手效率（难以快速定位职责边界）。
3. 回归验证稳定性（单点文件回归风险过高）。

用户明确要求“前端后端做好模块拆分，不要一股脑写到一个文件里面”。

## 目标

1. 将 control-plane 服务按“上下文/路由/执行编排/部署记录/AI 规划/请求解析”拆分。
2. 将 web 工作台按“页面状态编排 / 视图组件 / UI 常量与格式化”拆分。
3. 业务行为保持不变，原有测试继续通过。
4. 对 sandbox 执行链路做 Docker/K8s 级 smoke 验证，确保拆分不是仅静态重排。

## 非目标

1. 不改变现有 API 协议与数据模型语义。
2. 不引入新的鉴权、路由体系或状态管理框架。
3. 不在本阶段扩展新业务功能。

## 方案

### 一、后端（apps/control-plane）

按职责拆分：

- `server-context.ts`：控制面运行上下文、依赖注入类型、sandbox 解析函数。
- `parsers.ts`：请求参数解析与基础校验。
- `ai-planning.ts`：AI rule-based planning 策略与命令生成。
- `deployments.ts`：部署记录模型、target 解析、记录创建。
- `task-execution.ts`：task 级运行编排（task+sandbox 绑定、执行、状态回写）。
- `routes/task-routes.ts`：Project/Task/AI/预览/部署/文件/日志路由。
- `routes/sandbox-routes.ts`：sandbox 生命周期与 runtime 透传路由。
- `server.ts`：仅保留 Fastify 组装、路由注册、GC hook、统一错误处理。

### 二、前端（apps/web）

按“编排层 + 视图层 + 展示工具层”拆分：

- `App.tsx`：保留状态编排和任务流控制。
- `components/workbench/project-list-panel.tsx`：项目列表面板。
- `components/workbench/project-create-panel.tsx`：项目创建面板。
- `components/workbench/project-workbench-panel.tsx`：任务中心、执行、日志、预览、部署、文件面板。
- `workbench-constants.ts`：项目类型、状态文案、Badge variant。
- `workbench-formatters.ts`：日志与空值格式化。

## 风险与应对

1. **风险：拆分后路由注册遗漏导致接口 404。**  
   应对：control-plane 单测全量回归 + build。
2. **风险：前端拆分后事件回调链路断裂。**  
   应对：`App.test.tsx` 回归 + web build。
3. **风险：sandbox 链路在真实容器环境下行为偏差。**  
   应对：保留 Docker 镜像构建并执行 task run-command smoke（含文件读写与 sandbox 删除）。

## 验收标准

1. `server.ts` 和 `App.tsx` 不再承担全部职责，核心逻辑已迁移到独立模块。
2. `pnpm --filter @vibe-work/control-plane test`、`build` 通过。
3. `pnpm --filter @vibe-work/web test`、`build` 通过。
4. `go test ./...`（runtime-agent）通过。
5. Docker/K8s smoke 验证 task 执行链路与 sandbox 清理通过。
