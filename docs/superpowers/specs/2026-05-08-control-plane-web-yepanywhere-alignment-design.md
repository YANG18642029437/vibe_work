# control-plane 与 web 对齐 yepanywhere 的改造设计

日期：2026-05-08  
状态：设计中（待按执行计划分阶段落地）  
关联文档：  
- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`
- `docs/superpowers/specs/2026-05-08-yepanywhere-hard-cut-design.md`

## 1. 目标与范围

本设计文档只覆盖以下 4 项：

1. `control-plane` 结构治理：统一返回、统一异常、统一拦截器、传统四层分层、Lombok、`common` 放实体、请求响应使用 `vo/bo/dto`。
2. `web` 对话展示升级：对齐 `yepanywhere` 的多种对话/工具渲染，而不是只显示最终文本。
3. 对话框下方工具按钮：严格参考 `yepanywhere` 的按钮行为、实现方式与落地步骤。
4. 文件预览区改造：最右侧改为 tag/tab 结构（参照图 4 的交互风格）。

## 2. control-plane 架构改造设计

### 2.1 目标结构（四层）

`controller -> biz -> service/impl -> mapper`

这里的 `mapper` 明确定义为 **MyBatis-Plus 持久化层**（数据访问层），不是对象转换层。

关键修正：

1. `apps/control-plane` 的**模块拆分保持现状不变**，不新增 `control-plane-biz` 等新模块。
2. 四层架构只要求在 `control-plane-app` 模块内部落地。

模块边界保持（不新增模块）：

```text
apps/control-plane/
  ├── control-plane-app
  ├── control-plane-agent-session
  ├── control-plane-sandbox-core
  ├── control-plane-opensandbox
  ├── control-plane-postgres-mybatis
  └── control-plane-common
```

`control-plane-app` 内部按包拆分建议（`mapper` 在 app 内）：

```text
control-plane-app/src/main/java/com/vibework/controlplane/
  ├── controller/
  ├── biz/
  ├── service/
  │   └── impl/
  ├── mapper/
  └── config/
```

`mapper` 层承载在 `control-plane-app` 内部：

```text
control-plane-app/src/main/java/com/vibework/controlplane/
  ├── mapper/        (MyBatis-Plus BaseMapper/Mapper 接口)
  ├── entity/        (DB 实体，可按职责放到 common 再按模块引用)
  └── config/        (MyBatis-Plus 与数据源接入配置)
```

说明：

1. DTO/BO/VO 的对象转换放 `assembler` 或 `convertor`，不占用 `mapper` 命名。
2. `mapper` 命名只用于 MyBatis-Plus 持久化。
3. 现有 `control-plane-agent-session`、`control-plane-sandbox-core`、`control-plane-opensandbox` 继续保持当前职责。

### 2.2 统一返回类

新增 `ResultData<T>`（建议放 `control-plane-common/response`）：

```java
public class ResultData<T> {
    public static Integer SUCCESS = 0;
    public static Integer FAIL = 1;
    private Integer code;
    private T data;
    private String message;
    private Map<String,Object> expandData = new HashMap<String,Object>();

    public static <T> ResultData<T> success() {
        return success(null, "success");
    }

    public static <T> ResultData<T> success(T data) {
        return success(data, "success");
    }

    public static <T> ResultData<T> success(T data, String message) {
        ResultData<T> result = new ResultData<>();
        result.setCode(SUCCESS);
        result.setData(data);
        result.setMessage(message);
        return result;
    }

    public static <T> ResultData<T> fail(String message) {
        ResultData<T> result = new ResultData<>();
        result.setCode(FAIL);
        result.setMessage(message);
        return result;
    }

    public static <T> ResultData<T> fail(String message, Map<String, Object> expandData) {
        ResultData<T> result = fail(message);
        if (expandData != null) {
            result.setExpandData(expandData);
        }
        return result;
    }
}
```

规则：

1. Controller 全部返回 `ResultData<T>`，不再裸返回业务对象。
2. 成功默认 `code=ResultData.SUCCESS`，失败默认 `code=ResultData.FAIL`。
3. 前端主流程依赖 `code/message/data`，扩展字段放 `expandData`。
4. 统一使用 `ResultData.success(...)` / `ResultData.fail(...)`，禁止在业务代码里手写 `new ResultData<>() + setCode/setMessage`，避免返回风格不一致。

### 2.3 统一异常类 + 全局异常处理

新增：

1. `BizException`：包含 `errorCode`、`message`、`httpStatus`。
2. `GlobalExceptionHandler`（`@RestControllerAdvice`）：
   - `BizException` -> 业务错误码；
   - 参数校验异常 -> `INVALID_ARGUMENT`；
   - 兜底异常 -> `INTERNAL_ERROR`。

输出统一走 `ResultData<?>`。

异常拦截统一返回规则：

1. `code` 固定为 `ResultData.FAIL`。
2. `message` 统一使用异常对象的 `message`（`ex.getMessage()`）；为空时回退 `"系统异常"`。
3. `data` 统一返回 `null`。
4. `expandData` 可选补充 `errorCode`、`requestId` 等排障字段。

### 2.4 统一拦截器

新增 `HandlerInterceptor`：

1. 生成/透传 `requestId`（header 优先，缺省自动生成）；
2. 记录接口耗时、状态码、项目 ID、session ID（如有）；
3. 将 `requestId` 放入 MDC，供日志链路追踪；
4. 为后续灰度和审计埋点留扩展点。

### 2.5 Lombok 引入

在 `control-plane` 父 `pom.xml` 统一管理 Lombok 依赖与 annotationProcessor。  
原则：

1. DTO/VO/BO/Entity 优先使用 `@Data/@Getter/@Builder`；
2. 避免手写样板 getter/setter；
3. 保持显式构造函数用于关键不可变对象。

### 2.6 common 中实体与 VO/BO/DTO 约束

角色定义：

1. `entity`：持久化实体（与 mapper 对齐，不暴露给 controller）。
2. `dto`：跨模块/跨层传输对象。
3. `bo`：业务编排入参出参（biz 层）。
4. `vo`：接口响应对象（controller 层输出）。

约束：

1. Controller 不直接返回 Entity。
2. Mapper 层不依赖 VO。
3. DTO/BO/VO 的命名要能看出层级职责。
4. `mapper` 只处理持久化，不做 DTO/VO 转换。

### 2.7 分阶段实施步骤

1. 建立 `ResultData`、`BizException`、`GlobalExceptionHandler`、`TraceIdInterceptor` 基础设施。
2. 先改 `ProjectController` 与 session 相关 controller，完成统一输出。
3. **仅在 `control-plane-app` 内**将现有 `application` 逻辑按 `biz -> service/impl -> mapper` 包结构切分；数据访问统一通过 `control-plane-app` 内的 MyBatis-Plus `mapper` 完成。
4. 在 `control-plane-common` 新建 `entity/dto/vo/bo` 并迁移模型。
5. 接入 Lombok 并清理样板代码。

### 2.8 其他模块是否也使用四层（结论）

基于当前 `apps/control-plane` 模块现状，建议如下：

1. `control-plane-app`：**必须使用四层**（核心 Web API 入口，最适合统一治理）。
2. `control-plane-agent-session`：**建议使用四层**（有明确业务编排、仓储接口、外部 client 调用，适合分层）。
3. `control-plane-opensandbox`：**不强制四层**（定位是 OpenSandbox SDK 适配器，建议保持 gateway + config 轻量结构）。
4. `control-plane-sandbox-core`：**不强制四层**（定位是抽象契约与模型定义，建议保持 domain model + gateway interface）。
5. `control-plane-postgres-mybatis`：不作为四层中的 `mapper` 承载层；仅保留历史兼容或基础设施支持能力（如迁移脚本/历史连接逻辑），新的业务持久化入口统一收敛到 `control-plane-app/mapper`。
6. `control-plane-common`：**不使用四层**（共享类型与基础组件，按职责包分组即可）。

说明：四层架构应优先用于“有业务编排和用例流转”的模块；纯适配器/纯模型模块不建议硬套四层。

### 2.9 配置统一放 `config` 目录

所有模块统一约定：配置相关类放在该模块自己的 `config` 包下。

建议：

1. `control-plane-app`
   - `config/ControlPlaneBeans.java`
   - `config/WebMvcConfig.java`
   - `config/TraceIdInterceptor.java`
   - `config/GlobalExceptionHandler.java`（若继续全局处理可放 `controller/advice`，二选一后固定）
2. `control-plane-agent-session`
   - `config/AgentSessionModuleConfig.java`（repository/service/biz 装配）
3. `control-plane-opensandbox`
   - `config/OpenSandboxProperties.java`
   - `config/OpenSandboxConfig.java`（SDK client bean、gateway bean）
4. `control-plane-sandbox-core`
   - `config/FakeSandboxConfig.java`（仅本地/dev profile）

规则：

1. 禁止把配置类散落在 `controller`、`service`、`opensandbox` 根包。
2. 配置类命名统一 `*Config` / `*Properties` / `*AutoConfiguration`。
3. profile 条件、`@ConfigurationProperties`、`@Bean` 全部放 `config` 包中维护。

---

## 3. 第二条（重点）：yepanywhere 对话展示的具体实现

本节为“源码级对照”，回答“怎么实现、步骤是什么、核心代码是什么、请求响应体是什么样的”。

### 3.1 实现步骤（yepanywhere 的真实链路）

步骤 1：加载会话与增量消息  
- 入口：`packages/client/src/hooks/useSessionMessages.ts`
- 先走 REST `GET /api/projects/:projectId/sessions/:sessionId` 拉初始消息，再接 stream 增量。

步骤 2：建立会话订阅并接收事件  
- 入口：`packages/client/src/hooks/useSessionStream.ts`
- 通过 `WebSocketConnection -> RelayProtocol.subscribeSession()` 订阅 session channel。
- 服务端由 `packages/server/src/subscriptions.ts#createSessionSubscription()` 按事件类型推送。

步骤 3：把原始 Message 转换成 RenderItem  
- 入口：`packages/client/src/lib/preprocessMessages.ts`
- 关键能力：
  - `tool_use` 与 `tool_result` 配对；
  - `thinking`、`text`、`system`、`session_setup` 分类；
  - orphan 工具与 pending 审批状态处理；
  - markdown augment 注入。

步骤 4：按 turn 分组渲染  
- 入口：`packages/client/src/components/MessageList.tsx`
- `groupItemsIntoTurns()` 将 assistant 多块内容归并成一个 turn，用户消息独立显示。

步骤 5：按工具类型走 renderer registry  
- 入口：`packages/client/src/components/renderers/tools/index.tsx`
- 通过 alias 归一化（如 `exec_command -> Bash`、`apply_patch -> Edit`），再分发到具体 renderer。

### 3.2 核心代码清单（必须对照）

#### Client 侧

1. `packages/client/src/lib/preprocessMessages.ts`  
   消息预处理核心，决定“为什么能展示这么多种消息形态”。
2. `packages/client/src/types/renderItems.ts`  
   `RenderItem` 统一模型（`text/thinking/tool_call/user_prompt/session_setup/system`）。
3. `packages/client/src/components/MessageList.tsx`  
   turn 分组与消息列表渲染。
4. `packages/client/src/components/RenderItemComponent.tsx`  
   各类型 RenderItem 到 UI 组件的最终分发。
5. `packages/client/src/components/renderers/tools/index.tsx`  
   工具渲染注册中心与工具别名映射。
6. `packages/client/src/components/blocks/ToolCallRow.tsx`  
   工具行（pending/complete/error/aborted、summary、inline）。

#### Server 侧

1. `packages/server/src/routes/sessions.ts`  
   会话 REST 接口（start/create/resume/queue/get）。
2. `packages/server/src/subscriptions.ts`  
   session stream 事件推送（`connected/message/status/mode-change/...`）。
3. `packages/shared/src/relay.ts`  
   WS relay 协议体定义（request/response/subscribe/event/upload）。

### 3.3 请求/响应体（yepanywhere 现状）

#### A. REST：读取会话

`GET /api/projects/{projectId}/sessions/{sessionId}`

响应主体：

```json
{
  "session": {},
  "messages": [],
  "ownership": {
    "owner": "self",
    "processId": "proc_xxx",
    "permissionMode": "default",
    "modeVersion": 3
  },
  "pendingInputRequest": null,
  "slashCommands": [],
  "pagination": {
    "hasOlderMessages": true,
    "totalMessageCount": 120,
    "returnedMessageCount": 40
  }
}
```

#### B. REST：创建并发送首条消息

`POST /api/projects/{projectId}/sessions`

请求体（关键字段）：

```json
{
  "message": "你好",
  "mode": "default",
  "model": "default",
  "thinking": "auto",
  "provider": "codex",
  "executor": "my-ssh-host",
  "attachments": []
}
```

响应体：

```json
{
  "sessionId": "sess_xxx",
  "processId": "proc_xxx",
  "permissionMode": "default",
  "modeVersion": 1
}
```

#### C. REST：会话中继续发消息

`POST /api/sessions/{sessionId}/messages`

请求体（关键字段）：

```json
{
  "message": "继续",
  "mode": "acceptEdits",
  "attachments": [],
  "tempId": "tmp_xxx",
  "thinking": "on:high",
  "deferred": false
}
```

响应体：

```json
{
  "queued": true,
  "restarted": false,
  "processId": "proc_xxx"
}
```

#### D. WS Relay：订阅 session（请求体）

消息类型：`subscribe`（见 `packages/shared/src/relay.ts`）

```json
{
  "type": "subscribe",
  "subscriptionId": "sub_xxx",
  "channel": "session",
  "sessionId": "sess_xxx",
  "lastEventId": "evt_123"
}
```

#### E. WS Relay：服务端事件（响应体）

统一 envelope：

```json
{
  "type": "event",
  "subscriptionId": "sub_xxx",
  "eventType": "message",
  "eventId": "evt_124",
  "data": {}
}
```

常见 `eventType`：

1. `connected`
2. `message`
3. `status`
4. `mode-change`
5. `markdown-augment`
6. `pending`
7. `deferred-queue`
8. `session-id-changed`
9. `complete`
10. `heartbeat`

### 3.4 对齐到我们 `web + agent-dialog` 的落地要求

1. web 不直接渲染“最终文本数组”，必须引入 `RenderItem` 中间层。
2. `tool_use/tool_result` 必须在预处理阶段配对，避免 UI 中断裂成两段。
3. stream 事件模型与字段命名尽量按 yepanywhere 对齐，降低后续迁移成本。
4. 保留 fallback renderer，未知块不丢弃，按结构化 JSON 可展开展示。
5. 运行期接口归属固定为 `agent-dialog`：`message/sse/mode/hold/input/upload/files/transcript/approval/process` 全部直连 `agent-dialog`；`control-plane` 只负责项目、session 引导和 sandbox 生命周期。

### 3.5 运行期接口归属补充表（vibe_work）

1. `control-plane`（非运行期）
   - 项目管理：创建/查询项目
   - session 引导：创建/恢复 session 元信息、下发 runtime 访问基址/凭证
   - sandbox 生命周期：create/resume/delete、preview descriptor
2. `agent-dialog`（运行期）
   - 对话消息：send/queue/interrupt
   - 事件流：SSE subscribe/replay/live
   - 模式控制：mode/hold
   - 用户交互：approval/input
   - 文件能力：workspace files/read
   - 会话恢复：transcript/pending 状态
3. `web` 约束
   - 进入工作台后，所有运行期交互只调用 `agent-dialog`，不再通过 `control-plane` 代理。

### 3.6 “严格对齐 yepanywhere”接口映射表（新增）

说明：

1. 下表用于把 `yepanywhere` 接口语义映射到 `vibe_work` 当前/目标接口，避免实现时二次猜测。
2. 运行期接口统一归属 `agent-dialog`。
3. `control-plane` 里已有的运行期代理接口（如 `/projects/{projectId}/files*`）标记为兼容态，后续下线。

| 能力 | yepanywhere 接口 | vibe_work 对齐接口 | 归属 | 请求字段映射（核心） | 响应字段映射（核心） | 状态 |
|---|---|---|---|---|---|---|
| 创建项目 | `POST /api/projects` | `POST /projects` | control-plane | `path`（yep） -> `{name,description,provider}`（当前） | `project`（yep） -> `ProjectCardView` | 已实现（结构不同，语义一致） |
| 项目列表 | `GET /api/projects` | `GET /projects` | control-plane | - | `{projects[]}`（yep） -> `ProjectListView.items[]` | 已实现 |
| 创建/恢复项目 session | `POST /api/projects/{projectId}/sessions` | `POST /projects/{projectId}/session` | control-plane | `message/options`（yep） -> `{browserClientId,workspacePath}`（当前引导） | `{sessionId,processId,...}`（yep） -> `ProjectSessionView`（含 sandbox/runtime 元信息） | 已实现（定位为引导层） |
| 获取项目 session 视图 | `GET /api/projects/{projectId}/sessions/{sessionId}` | `GET /projects/{projectId}/session` | control-plane | - | yep 返回 `session+messages`，我们返回 `ProjectSessionView`（不含运行消息） | 已实现 |
| 发送消息 | `POST /api/sessions/{sessionId}/messages` | `POST /v1/sessions/{sessionId}/messages` | agent-dialog | `message`（yep） -> `input.text`；`mode` -> `overrides.permissionMode`；`attachments` -> `input.attachments`；`tempId` -> `messageId` | `{queued,restarted,processId}`（yep） -> `{accepted,runId,queuedPosition,effective}` | 已实现（字段名差异，语义对齐） |
| SSE 订阅 | WS `subscribe(channel=session)` | `GET /v1/sessions/{sessionId}/events/stream?browserClientId=...` | agent-dialog | `sessionId,lastEventId`（yep） -> 路径参数 + `Last-Event-ID` header | `event` envelope（yep） -> `id+event+data` SSE 事件 | 已实现（传输协议不同） |
| 中断运行 | `POST /api/processes/{processId}/interrupt` | `POST /v1/sessions/{sessionId}/interrupt` | agent-dialog | `processId`（yep） -> `sessionId`（当前） | `{interrupted,...}` | 已实现 |
| 模式切换 | `PUT /api/sessions/{sessionId}/mode` | （目标）`PUT /v1/sessions/{sessionId}/mode` | agent-dialog | `mode` -> `permissionMode` | `permissionMode/modeVersion` | 待补齐（文档已锁定归属） |
| hold/resume | `PUT /api/sessions/{sessionId}/hold` | （目标）`PUT /v1/sessions/{sessionId}/hold` | agent-dialog | `hold:boolean` | `isHeld/state` | 待补齐 |
| 审批输入 | `POST /api/sessions/{sessionId}/input` | `POST /v1/sessions/{sessionId}/approvals/{approvalId}` | agent-dialog | `response`（yep） -> `decision`（approved/denied） | `{accepted,...}` | 已实现（模型不同） |
| 文件树 | （yep 文件能力） | `GET /v1/sessions/{sessionId}/workspace/files` | agent-dialog | `sessionId` | `entries/workspacePath/refreshedAt` | 已实现 |
| 文件读取 | （yep 文件能力） | `GET /v1/sessions/{sessionId}/workspace/files/read?path=` | agent-dialog | `path` | `content/truncated/sizeBytes` | 已实现 |
| transcript 拉取 | （yep persisted/session API） | `GET /v1/sessions/{sessionId}/transcript?afterSeq=` | agent-dialog | `afterSeq/limit` | `events/latestSeq/hasMore` | 已实现 |

补充约束（必须执行）：

1. `apps/web/src/lib/api/agent-dialog-client.ts` 作为运行期唯一 API 入口；新功能不得再向 `control-plane` 增加运行期代理接口。
2. `apps/web/src/lib/api/control-plane-client.ts` 只保留项目管理、session 引导、sandbox 预览发现类接口。
3. 兼容期结束后移除 `control-plane` 的 `/projects/{projectId}/files` 与 `/projects/{projectId}/files/read`。

---

## 4. 对话框下方工具按钮（严格对齐 yepanywhere）

参考代码：  
- `packages/client/src/components/MessageInput.tsx`  
- `packages/client/src/components/MessageInputToolbar.tsx`  
- `packages/client/src/components/ModeSelector.tsx`  
- `packages/client/src/components/SlashCommandButton.tsx`  
- `packages/client/src/components/VoiceInputButton.tsx`  
- `packages/client/src/components/ContextUsageIndicator.tsx`

### 4.1 图三按钮与 yepanywhere 组件映射

图三底部工具栏从左到右对应：

1. `Ask before edits` -> `ModeSelector`
2. 回形针 -> 附件按钮（`MessageInputToolbar` 内部）
3. 时钟图标 -> thinking 模式切换按钮（`MessageInputToolbar` + `useModelSettings`）
4. 麦克风 -> `VoiceInputButton`
5. `/` -> `SlashCommandButton`（仅在有 commands 时显示）
6. `31%` 圆环 -> `ContextUsageIndicator`
7. 发送箭头/停止方块/队列按钮 -> `MessageInputToolbar` actions 区

说明：图三里的时钟按钮在 yepanywhere 语义是 thinking mode，不是“历史消息”按钮。

### 4.2 每个按钮“做什么 + 怎么实现 + 调什么接口”

#### 4.2.1 模式按钮（Ask before edits）

用途：

1. 切换权限模式：`default` / `acceptEdits` / `plan` / `bypassPermissions`。
2. 切换 hold/resume（软暂停）。

实现方式：

1. UI：`ModeSelector`（桌面 dropdown，移动端 bottom sheet）。
2. 状态：`useSession` 中 `localMode/serverMode/modeVersion`。
3. 交互：选模式时先更新本地，再请求服务端确认版本。

接口：

1. `PUT /api/sessions/{sessionId}/mode`
   - 请求：`{"mode":"acceptEdits"}`
   - 响应：`{"permissionMode":"acceptEdits","modeVersion":4}`
2. `PUT /api/sessions/{sessionId}/hold`
   - 请求：`{"hold":true}`
   - 响应：`{"isHeld":true,"holdSince":"...","state":"hold"}`

核心代码：

1. `packages/client/src/components/ModeSelector.tsx`
2. `packages/client/src/hooks/useSession.ts`（`setPermissionMode`）
3. `packages/client/src/api/client.ts`（`setPermissionMode` / `setHold`）

#### 4.2.2 附件按钮（回形针）

用途：

1. 选择文件上传。
2. 支持粘贴板图片/文件粘贴上传。

实现方式：

1. `MessageInput` 维护隐藏 `<input type="file">`。
2. 点击按钮触发 `fileInput.click()`。
3. `onPaste` 拦截 `clipboardData.items` 的 file 项并上传。

接口链路：

1. 客户端 `uploadFile(...)`。
2. 走 WS relay `upload_start/upload_chunk/upload_end`（`packages/shared/src/relay.ts`）。
3. 上传完成后作为 `attachments` 进入发消息接口。

核心代码：

1. `packages/client/src/components/MessageInput.tsx`（`handleFileSelect/handlePaste`）
2. `packages/client/src/components/MessageInputToolbar.tsx`（attach button）
3. `packages/client/src/api/upload.ts`、`packages/client/src/lib/connection/RelayProtocol.ts`

#### 4.2.3 thinking 按钮（时钟）

用途：

1. 快速循环切换 thinking：`off -> auto -> on`。
2. 影响下一次 start/resume/queue 请求中的 thinking 配置。

实现方式：

1. 本地持久化：`useModelSettings`（server-scoped localStorage）。
2. 按钮点击 `cycleThinkingMode()`，只改客户端偏好。
3. 真正发消息时把 thinking 参数带到请求体。

请求体字段（示例）：

```json
{
  "message": "继续",
  "thinking": "on:high"
}
```

核心代码：

1. `packages/client/src/hooks/useModelSettings.ts`
2. `packages/client/src/components/MessageInputToolbar.tsx`（thinking toggle button）
3. `packages/client/src/components/MessageInput.tsx`（提交时携带 thinking）

#### 4.2.4 语音按钮（麦克风）

用途：

1. 启停录音。
2. 实时展示 interim transcript，结束后合并进输入框。

实现方式：

1. `VoiceInputButton` 封装 `Web Speech API`。
2. `stopAndFinalize()` 在发送前回收未提交中间文本。
3. `Ctrl+Space` 快捷启停语音。

核心代码：

1. `packages/client/src/components/VoiceInputButton.tsx`
2. `packages/client/src/hooks/useSpeechRecognition.ts`
3. `packages/client/src/components/MessageInput.tsx`（`handleVoiceTranscript`）

#### 4.2.5 slash 按钮（`/`）

用途：

1. 列出可用 slash commands。
2. 选中后把 `/command` 插入输入框。

显示条件：

1. 只有 `commands.length > 0` 时显示。
2. command 来源：stream init 或 REST `slashCommands` 回填。

实现方式：

1. `SlashCommandButton` 弹出菜单。
2. `onSelectCommand` 回填输入框文本。

核心代码：

1. `packages/client/src/components/SlashCommandButton.tsx`
2. `packages/client/src/hooks/useSession.ts`（`setSlashCommands`）
3. `packages/server/src/routes/sessions.ts`（metadata/session 响应携带 `slashCommands`）

#### 4.2.6 上下文占用（31% 圆环）

用途：

1. 显示 context window 使用比例。
2. 提前提示“接近压缩阈值”。

实现方式：

1. UI：`ContextUsageIndicator`（圆环 + 百分比文本）。
2. 数据：服务端从最近 assistant usage 计算，写到 session/contextUsage。

核心代码：

1. `packages/client/src/components/ContextUsageIndicator.tsx`
2. `packages/server/src/routes/sessions.ts`（`extractContextUsageFromSDKMessages`）
3. `packages/server/src/supervisor/types.ts`（`ContextUsage`）

#### 4.2.7 发送/停止/队列按钮

用途：

1. 发送：立即发送消息。
2. 停止：中断当前运行（thinking/running 状态）。
3. 队列：当前轮还在跑时先排队下一条（deferred）。

显示条件（yepanywhere 行为）：

1. `onQueue && canSend` -> 显示 queue；
2. `isRunning && isThinking && !canSend` -> 显示 stop；
3. 其他情况 -> 显示 send。

键盘行为：

1. 桌面 `Enter` 发送，`Shift+Enter/Ctrl+Enter` 换行；
2. agent 运行时 `Ctrl+Enter` 走 queue（deferred）；
3. 移动端 `Enter` 默认换行，只能点发送按钮。

接口：

1. 发送/队列：`POST /api/sessions/{sessionId}/messages`
   - 普通发送：`{"message":"hi","deferred":false}`
   - 队列发送：`{"message":"next","deferred":true}`
2. 停止：`POST /api/processes/{processId}/interrupt`（或 abort fallback）

核心代码：

1. `packages/client/src/components/MessageInput.tsx`（`handleSubmit` / `handleQueue` / `handleKeyDown`）
2. `packages/client/src/components/MessageInputToolbar.tsx`（按钮可见性逻辑）
3. `packages/client/src/api/client.ts`（`queueMessage` / `interruptProcess` / `abortProcess`）

### 4.3 按钮实现步骤（用于我们落地）

#### 步骤 1：先复制结构，不先改视觉

1. 先在我们 `web` 中创建与 yepanywhere 同构的 `MessageInput + MessageInputToolbar + ModeSelector` 组合。
2. 保持按钮顺序：`mode -> attach -> thinking -> voice -> slash -> context -> queue/stop/send`。

#### 步骤 2：接入状态机

1. 建立 `isRunning/isThinking/canSend/mode/contextUsage/slashCommands/attachments` 状态。
2. 不满足条件的按钮必须隐藏或禁用，不做“全部常显”。

#### 步骤 3：接入后端接口

1. mode/hold 只对接 `agent-dialog` 接口。
2. send/queue/stop 对接 session/process 接口。
3. 附件上传先走本地联调，再接 sandbox 通道。

#### 步骤 4：补键盘与输入细节

1. 实现 `Enter/Ctrl+Enter/Shift+Enter`。
2. 实现 IME 组合输入不误发送。
3. 实现粘贴文件上传与语音 interim/final 合并。

#### 步骤 5：验收（图三对照）

1. 视觉：按钮顺序、状态样式与图三一致。
2. 行为：每个按钮都能触发正确状态变化与 API 请求。
3. 异常：断连、上传失败、权限失败时有明确提示，不 silent fail。

---

## 5. 右侧文件预览改造（tag/tab）

目标：最右侧预览区改为“多标签页”结构，避免覆盖式单视图。

### 5.1 交互定义

1. 点击中栏文件时在右侧打开一个 tab（已打开则激活）。
2. tab 支持关闭、切换、刷新预览。
3. 保留一个固定 `预览` tab（用于 runtime URL）。
4. 文件 tab 与 runtime tab 共存，不互相覆盖。

### 5.2 实施步骤

1. 新增 `PreviewTabsState`（activeTabId + openedTabs[]）。
2. 文件树点击触发 `openFileTab(path)`。
3. runtime preview 使用固定 tab key（如 `runtime-preview`）。
4. 右栏 body 根据 active tab 渲染：
   - 文件：文本预览（后续可扩展 markdown/code）。
   - 运行预览：iframe/status。

---

## 6. 验收标准

1. control-plane 响应全部统一为 `ResultData<T>`。
2. `ResultData` 返回统一通过工厂方法 `success()/fail()` 生成，不允许 Controller/Biz/Service 手写 `setCode`。
3. web 对话可展示至少以下类型：`text`、`thinking`、`tool_call`、`tool_result`、`system`、`session_setup`。
4. 输入框下工具按钮行为与 yepanywhere 一致（模式、附件、thinking、语音、slash、context、queue/stop/send）。
5. 右侧支持多 tab 文件预览 + runtime 预览共存。
6. 新文档与实现步骤可直接作为执行计划输入，不依赖口头补充。
