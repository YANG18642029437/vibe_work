# Control-plane 与 Web 对齐 Yepanywhere 执行计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变 `apps/control-plane` 模块边界的前提下，完成 `control-plane-app` 四层治理、统一返回与异常拦截，并把 `web + agent-dialog` 的运行期交互和 UI 行为严格对齐到 yepanywhere 的可用基线。

**Architecture:** `control-plane` 继续负责项目/session/sandbox 生命周期；运行期（消息、SSE、审批、模式、文件、transcript）统一由 `agent-dialog` 提供。`web` 进入工作台后只通过 `agent-dialog-client` 走运行期 API，并在前端引入 RenderItem 预处理与工具按钮状态机，实现与 yepanywhere 对齐的消息类型展示与输入区交互。

**Tech Stack:** Java 21 + Spring Boot + MyBatis-Plus + Lombok, TypeScript + Fastify + Vitest, React + Vite + shadcn/ui + TanStack Query.

---

## 范围锁定

本计划只覆盖以下四块（与设计文档一致）：

1. `control-plane-app` 四层落地（`controller -> biz -> service/impl -> mapper`），`mapper` 明确为 `control-plane-app` 下的包目录（MyBatis-Plus 持久化层），不是独立模块。
2. `ResultData`（含 `success()/fail()` 工厂方法）、统一异常类、统一拦截器。
3. `web` 对话展示、输入栏工具按钮与 yepanywhere 对齐。
4. 右侧预览区改为 tab/tag 结构，并与文件预览共存。

---

## Task 0: 基线冻结与可回归环境

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/README.md`

- [ ] **Step 1: 冻结接口归属与验收口径**
  - 核对并固定：运行期 API 仅归属 `agent-dialog`；`control-plane` 只保留项目/session 引导/sandbox 生命周期。

- [ ] **Step 2: 固化联调启动命令**
  - 写入 README 的本地联调命令（control-plane、agent-dialog、web 三端）与默认端口。

- [ ] **Step 3: 记录人工验收路径**
  - 验收链接模板：
    - `http://127.0.0.1:5173/`
    - `http://127.0.0.1:5173/projects/{projectId}`

---

## Task 1: ResultData + 异常拦截 + Trace 拦截器

**Files:**
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/common/response/ResultData.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-common/src/main/java/com/vibework/controlplane/common/exception/BizException.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/GlobalExceptionHandler.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/TraceIdInterceptor.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/WebMvcConfig.java`
- Delete: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ControlPlaneExceptionHandler.java`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`

- [x] **Step 1: 先写失败测试（统一响应形态）**
  - 补充 `ProjectControllerTest`：断言成功/失败均返回 `{code,data,message,expandData}`。
  - 失败场景断言 `code=1` 且 `message` 等于异常 message。

- [x] **Step 2: 实现 ResultData 工厂方法**
  - 提供 `success()` / `success(data)` / `success(data,message)` / `fail(message)` / `fail(message, expandData)`。
  - 规范：业务代码禁止手写 `setCode`。

- [x] **Step 3: 实现 BizException 与统一异常处理**
  - `GlobalExceptionHandler` 将业务异常、参数异常、兜底异常统一包装到 `ResultData.fail(...)`。
  - 保留 HTTP 状态码语义（例如参数异常 400，业务不存在 404）。

- [x] **Step 4: 实现 TraceId 拦截器**
  - 支持请求头透传或生成 `requestId`，写入响应头与 MDC。
  - 在异常返回中通过 `expandData.requestId` 暴露排障信息。

- [x] **Step 5: 运行验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q -pl control-plane-app -am test`
  - Expected: `ProjectControllerTest` 通过，响应结构一致。

---

## Task 2: control-plane-app 四层改造（仅 app 内）

**Files:**
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/ProjectBizService.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/impl/ProjectBizServiceImpl.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/mapper/ProjectMapper.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-agent-session/src/main/java/com/vibework/controlplane/session/application/AgentSessionService.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-agent-session/src/test/java/com/vibework/controlplane/session/AgentSessionServiceTest.java`

- [x] **Step 1: 先抽 Controller 入参/出参对象**
  - 把 `ProjectController` 内部 `record` 拆到 `dto/vo`（controller 层只做编排与参数转换）。

- [x] **Step 2: 新增 Biz 层**
  - 负责跨 service 组合、异常语义收敛、对外返回 VO。

- [x] **Step 3: 新增 Service 层与 Impl**
  - service 层承接单一业务能力（项目、session、preview）。
  - 复用 `control-plane-agent-session` 已有能力，不把复杂逻辑留在 controller。

- [x] **Step 4: 新增 control-plane-app 内 mapper 层**
  - 在 `control-plane-app/mapper` 下新增 MyBatis-Plus mapper，作为四层中的持久化入口。
  - 禁止把 mapper 放到独立模块作为四层层级实现。

- [x] **Step 5: 路由返回全部切到 ResultData**
  - `ProjectController` 所有 API 统一 `ResultData.success(...)`。

- [x] **Step 6: 回归验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q test`
  - Expected: `control-plane-app` 与 `control-plane-agent-session` 测试全部通过。

---

## Task 3: 配置归位与 Lombok 落地

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/pom.xml`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/pom.xml`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxProperties.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`

- [x] **Step 1: 在父 pom 统一 Lombok 版本与 annotation processor**
- [x] **Step 2: 配置类全部收敛到各模块 `config` 包**
- [x] **Step 3: 只迁移样板代码（不做业务重写）**
- [x] **Step 4: 编译验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q -DskipTests compile`

---

## Task 4: Web 对话类型渲染对齐（RenderItem 管线）

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/agent-events/event-types.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/agent-events/event-reducer.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/hooks/use-agent-session-stream.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/api/agent-dialog-client.ts`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/agent-events/event-reducer.test.ts`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: 先写失败测试**
  - 增加 `thinking/tool_call/tool_result/system/session_setup` 渲染断言。
  - 增加 `tool_use + tool_result` 配对断言。

- [x] **Step 2: 构建 RenderItem 预处理层**
  - 在 reducer 中引入“原始事件 -> RenderItem”转换，不直接渲染最终文本。

- [x] **Step 3: 更新 UI 渲染组件**
  - 对每种 RenderItem 建立对应展示块，未知类型走 fallback JSON 折叠面板。

- [x] **Step 4: 回归 stream 兼容**
  - 保持 SSE 断线重连/接管事件不回退到 `failed` 假阳性状态。

- [x] **Step 5: 运行验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web && pnpm test`
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web && pnpm typecheck`

---

## Task 5: 输入区工具按钮严格对齐 yepanywhere

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/chat/agent-dialog-panel.tsx`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/hooks/use-project-workspace-session.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/agent-events/event-reducer.ts`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/chat/agent-dialog-panel.test.tsx`

- [x] **Step 1: 定义按钮状态机**
  - `send / stop / queue` 三态切换条件与 yepanywhere 一致。

- [x] **Step 2: 模式按钮（permission mode）**
  - 接口调用统一走 `agent-dialog` 的 mode API（不经 control-plane）。

- [x] **Step 3: 附件、thinking、slash、上下文占用**
  - 按钮行为与 UI 位置对齐；`/` 仅在有 commands 时显示。
  - 备注：附件/语音已接入按钮交互占位，真实上传与语音识别链路后续补齐。

- [x] **Step 4: 键盘行为**
  - `Enter` 发送，`Shift+Enter` 换行，运行中支持 queue 行为。

- [ ] **Step 5: 人工验收**
  - 在项目页连续发送 5 轮消息，逐项验证模式切换、附件、slash、stop/queue。

---

## Task 6: 右侧预览改造成 tab/tag

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/pages/project-workspace-page.tsx`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/files/workspace-files-panel.tsx`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/preview/runtime-preview-panel.tsx`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/files/workspace-files-panel.test.tsx`
- Test: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/components/preview/runtime-preview-panel.test.tsx`

- [x] **Step 1: 增加 tab 状态模型**
  - `activeTabId + openedTabs[]`，支持固定 `runtime-preview` 标签。

- [x] **Step 2: 文件点击打开/激活标签**
  - 已存在标签激活，不重复创建；支持关闭标签。

- [x] **Step 3: 预览区与文件区并存**
  - 运行预览标签与文件标签可同时存在并切换。

- [x] **Step 4: 回归验证**
  - 打开多个文件 + 运行预览，切换后内容正确且不闪烁。

---

## Task 7: 运行期 API 收口与兼容接口下线准备

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/api/control-plane-client.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web/src/lib/api/agent-dialog-client.ts`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/superpowers/specs/2026-05-08-control-plane-web-yepanywhere-alignment-design.md`

- [x] **Step 1: Web 彻底停止调用 control-plane 文件代理接口**
  - 文件读写统一走 `agent-dialog /v1/sessions/{sessionId}/workspace/files*`。

- [x] **Step 2: 标记 control-plane 代理接口为 deprecated**
  - 先保留兼容，不立刻物理删除，避免联调中断。

- [x] **Step 3: 补齐接口映射表状态**
  - 将“已切流”项更新为完成，剩余待做项明确标注。

---

## 全量验证清单（每次阶段合并前执行）

- [x] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q test`
- [x] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/agent-dialog && pnpm test && pnpm typecheck`
- [x] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web && pnpm test && pnpm typecheck && pnpm lint`
- [ ] 人工验收：
  1. 创建项目并选择 provider（创建后不可变）。
  2. 进入项目自动创建/恢复单 session。
  3. 消息可发送，SSE 不出现异常重连。
  4. 工具按钮行为与 yepanywhere 对齐。
  5. 右侧 tab 预览可同时查看 runtime 与文件。

---

## 里程碑与提交建议

1. **Milestone A（后端治理）**：完成 Task 1~3，提交 `feat(control-plane): unify result/exception/interceptor and app four-layer skeleton`。
2. **Milestone B（聊天体验）**：完成 Task 4~5，提交 `feat(web): align render-item pipeline and input toolbar with yepanywhere`。
3. **Milestone C（预览与收口）**：完成 Task 6~7，提交 `feat(web/control-plane): preview tabs and runtime api ownership hardening`。

每个里程碑完成后都要给出可访问 URL 和人工验收步骤，再进入下一里程碑。
