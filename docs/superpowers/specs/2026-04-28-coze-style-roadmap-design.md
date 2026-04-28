# Coze 风格目标路线图设计

日期：2026-04-28

## 背景

用户明确要求：`vibe_work` 的主监督 Agent 必须持续不停推进，用户只做最终校验，最终效果对齐 Coze Code/Coze Coding。为避免“只做底层 sandbox、缺少产品闭环”，本阶段把 Coze 首页可见体验转化为 `vibe_work` 的最小路线图。

本设计基于 Browser Use 对 `https://code.coze.cn/home` 的观察记录，详见：

- `docs/research/2026-04-28-coze-code-home-observation.md`

## 目标

1. 明确 `vibe_work` 从 K8s Sandbox MVP 走向 Coze 风格工作台的阶段路线。
2. 保持每阶段都能独立验证、测试、总结、提交和 push。
3. 前后端用户工作流、control-plane API 和 sandbox 执行层必须共同推进，不能长期只停留在底层 Runtime Agent 或 API demo。
4. 保持 MVP 小闭环，不一次性引入完整多租户、商业化、复杂部署平台。

## Coze 风格最小目标

最终 `vibe_work` 至少要具备以下体验：

1. 用户输入自然语言需求。
2. 系统生成项目、任务和执行计划。
3. 主 Agent 自动拆分任务并调用 sandbox 执行。
4. 用户能查看任务状态、日志、文件、执行结果和测试结果。
5. 用户能获得预览或演示结果。
6. 阶段完成后自动生成总结、commit、push。
7. 用户只做最终验收。

## 阶段路线

### 阶段 1：执行层闭环（已完成）

能力：

- 创建 sandbox。
- 写文件。
- 执行命令。
- 读取日志。
- 删除 sandbox。
- TTL 自动 GC。

状态：已完成并已通过 K8s smoke test。

### 阶段 2：项目/任务账本 API（已完成）

新增后端实体：

```text
Project
  id
  name
  type
  prompt
  createdAt
  updatedAt

Task
  id
  projectId
  status
  planPath
  summaryPath
  sandboxId
  verificationStatus
  commitHash
  createdAt
  updatedAt
```

最小 API：

```http
POST /projects
GET  /projects
GET  /projects/:id
POST /projects/:id/tasks
GET  /projects/:id/tasks
GET  /tasks/:id
```

第一版仍使用内存存储，但接口和数据结构要为后续持久化留出边界。

### 阶段 3：任务执行编排

能力：

- 任务绑定 sandbox。
- 任务写入 plan。
- 任务执行命令。
- 任务收集日志和验证结果。
- 任务完成后写 summary。

第一版可以由 API 驱动，不引入 AI 模型调用；主监督 Agent 在本地执行实际智能编排。

### 阶段 4：用户前端工作台基础壳（下一阶段）

能力：

- 新增 `apps/web/` 前端应用。
- 提供项目列表、项目创建表单和自然语言需求输入。
- 项目创建成功后进入项目工作台。
- 工作台第一版至少显示项目元数据、任务列表、任务状态和运行入口。
- 前端通过 control-plane 的现有 Project / Task / Task run / Task logs API 取数。

第一版 UI 只服务于本地验证，但必须能被用户打开并完成项目创建到任务执行的主路径。

### 阶段 5：工作区文件与日志视图

能力：

- 按 task 展示绑定 sandbox 的日志快照。
- 按 task 展示 workspace 文件列表和文件内容。
- 支持任务执行后刷新文件和日志。
- 让用户能在页面上判断 Agent 做了什么、生成了哪些文件、测试是否通过。

### 阶段 6：预览服务闭环

能力：

- sandbox 内启动用户应用。
- control-plane 记录预览端口和 URL。
- 提供 `GET /tasks/:id/preview` 或类似 API。
- demo 能输出可访问预览地址。

### 阶段 7：部署入口与模板案例

能力：

- 提供页面上的部署入口和部署状态占位。
- 提供示例任务模板。
- 支持复制模板生成项目。
- 至少覆盖网页应用、智能体、工作流三类入口。

## 成功标准

1. 每个阶段都有设计文档、执行 plan、总结文档和测试记录。
2. 每个阶段完成后 commit 并 push。
3. 执行层相关变更必须通过 Docker 或 K8s 级验证。
4. 项目持续向 Coze 风格体验靠拢，后续阶段必须让用户能通过前端完成项目创建、任务执行、文件/日志查看、预览或部署入口体验。
5. 用户可以只看阶段最终结果和远端提交记录。
