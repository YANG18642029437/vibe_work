# Sandbox 三模式统一抽象执行计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans`（或 `superpowers:subagent-driven-development`）按任务逐项执行。所有步骤使用 checkbox（`- [ ]`）维护状态。

> 废弃说明：本计划仅作历史背景。control-plane 当前不再落地 `dockerOpenSandbox` / `kubernetesOpenSandbox` 两套真实模式，真实运行时统一为 `openSandbox`；后续实施以 `docs/superpowers/plans/2026-05-10-control-plane-opensandbox-single-mode-plan.md` 为准。

**Goal:** 把当前二选一 sandbox 开关重构为三模式运行时（`fakeSandbox` / `dockerOpenSandbox` / `kubernetesOpenSandbox`），并抽离统一共性契约，确保每种模式都具备完整项目运行能力（创建/恢复 session、workspace、preview、SSE 链路）。

**Architecture:** 保持现有模块边界不变。`control-plane` 继续负责项目/session/sandbox 生命周期，`agent-dialog` 继续负责运行期交互；三模式差异只体现在 sandbox gateway 与配置装配层，不分叉业务流程。

**Tech Stack:** Java 21, Spring Boot, MyBatis-Plus, OpenSandbox Official JVM SDK, pnpm scripts.

**Design Source:** `docs/superpowers/specs/2026-05-10-sandbox-runtime-three-mode-unification-design.md`

---

## 范围锁定

本计划只覆盖：

1. `vibe-work.sandbox.mode` 新配置体系与旧 `VIBE_WORK_FAKE_SANDBOX` 兼容。
2. `SandboxGateway` 共性契约升级（生命周期 + endpoint + preview）。
3. 三模式 gateway 落地（fake / docker-opensandbox / kubernetes-opensandbox）。
4. fake 模式 workspace 模拟补齐（目录与基础文件）。
5. README 与 smoke 验收命令更新。

不覆盖：

1. token 安全体系。
2. snapshot/持久卷正式实现。
3. 多项目共享 sandbox。

---

## Task 0: 基线冻结与回归入口

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/superpowers/specs/2026-05-10-sandbox-runtime-three-mode-unification-design.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/README.md`

- [x] **Step 1: 冻结命名与模式值**
  - 固定三种模式字符串：`fakeSandbox`、`dockerOpenSandbox`、`kubernetesOpenSandbox`。

- [x] **Step 2: 冻结验收入口**
  - 固定最小验收 URL：`http://127.0.0.1:5173/` 与 `http://127.0.0.1:5173/projects/{projectId}`。

- [x] **Step 3: 记录回滚开关**
  - 明确旧开关只做一版兼容，优先 `VIBE_WORK_SANDBOX_MODE`。

---

## Task 1: 新配置模型与模式枚举

**Files:**
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/enums/SandboxMode.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/properties/SandboxRuntimeProperties.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/resources/application.yml`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/config/ControlPlaneBeans.java`

- [x] **Step 1: 先补配置绑定测试（失败用例）**
  - 覆盖：mode 缺省值、非法值、旧开关兼容优先级。

- [x] **Step 2: 引入 `SandboxMode` 枚举**
  - 提供 fromString 映射与错误提示。

- [x] **Step 3: 引入 `SandboxRuntimeProperties`**
  - 结构包含：`sandbox.mode`、`sandbox.fake`、`sandbox.docker-opensandbox`、`sandbox.kubernetes-opensandbox`。

- [x] **Step 4: `ControlPlaneBeans` 切到 mode 装配**
  - 去掉 boolean 分支，改为 switch(mode) 选择 gateway。

- [x] **Step 5: 编译验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q -pl control-plane-app -am test`

---

## Task 2: `SandboxGateway` 共性契约升级

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/interfaces/SandboxGateway.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/vo/SandboxEndpointView.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/domain/bo/SandboxInstance.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`

- [x] **Step 1: 扩展接口**
  - 增加 `inspect`、`resolveEndpoint`、`renew`、`delete`（保留 `create/getPreview`）。

- [x] **Step 2: 补齐调用点**
  - `ProjectServiceImpl` 先接入最小 inspect 语义（保持现有业务行为不倒退）。

- [x] **Step 3: 单测回归**
  - 覆盖 `SandboxGateway` 新接口默认路径与异常映射。

- [x] **Step 4: 编译验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q test`

---

## Task 3: OpenSandbox 双模式实现（Docker/K8s）

**Files:**
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/DockerOpenSandboxGateway.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/KubernetesOpenSandboxGateway.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/DockerOpenSandboxProperties.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/config/KubernetesOpenSandboxProperties.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/OpenSandboxGateway.java`

- [x] **Step 1: 提取公共逻辑**
  - `create/getPreview/inspect/resolveEndpoint/exception mapper` 提取到抽象父类。

- [x] **Step 2: Docker 实现落地**
  - 读取 `sandbox.docker-opensandbox.*` 配置，走官方 SDK。

- [x] **Step 3: K8s 实现落地**
  - 读取 `sandbox.kubernetes-opensandbox.*` 配置，走同一套官方 SDK 调用路径。

- [x] **Step 4: 兼容保留**
  - 原 `OpenSandboxGateway` 过渡为 facade 或删除（按最小改动选择一种并在文档说明）。

- [x] **Step 5: 验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q -pl control-plane-opensandbox -am test`

---

## Task 4: fakeSandbox 工作空间模拟补齐

**Files:**
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/interfaces/WorkspaceProvisioner.java`
- Create: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/impl/DefaultWorkspaceProvisioner.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/impl/FakeSandboxGateway.java`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`

- [x] **Step 1: 加入 provision 流程**
  - session 创建/恢复前统一确保 `workspacePath`、`.agent-state` 存在。

- [x] **Step 2: 可配置初始化文件**
  - 在 fake 模式目录为空时，写入最小引导文件（可关）。

- [x] **Step 3: 文件面板验收**
  - Web 首次进入工作台应可见基础文件，不再出现“无文件可展示”的假空态（除非显式禁用初始化）。

- [x] **Step 4: 验证**
  - Run:
    - `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q test`

---

## Task 5: 三模式联调与 smoke 参数化

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/examples/smoke-session-runtime.sh`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/examples/smoke-workbench-runtime.sh`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/examples/smoke-opensandbox.sh`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/scripts/with-env.sh`

- [x] **Step 1: 脚本参数化**
  - 统一支持 `VIBE_WORK_SANDBOX_MODE`。
  - 已补：`scripts/with-env.sh` 支持新旧开关归一化（`VIBE_WORK_SANDBOX_MODE` 优先，`VIBE_WORK_FAKE_SANDBOX` 兼容）。
  - 已补：smoke 脚本同步兼容 `ResultData.data.*` 统一响应结构。

- [x] **Step 2: fake 模式验收脚本**
  - `fakeSandbox` 模式下验证：create project -> create session -> send message -> reload restore。
  - 已验证：`smoke-session-runtime.sh`、`smoke-workbench-runtime.sh` 均通过。

- [ ] **Step 3: docker 模式验收脚本**
  - `dockerOpenSandbox` 模式下验证：OpenSandbox SDK 创建容器 + endpoint 可用。
  - 当前阻塞：本机 `127.0.0.1:8081` 无 OpenSandbox server（连接不可达），create session 返回 `OpenSandbox create failed: INTERNAL_UNKNOWN_ERROR`（HTTP 400），待 runtime 就绪后复测并打勾。

- [x] **Step 4: k8s 模式 stub 验收**
  - 无真实 K8s 时至少完成配置装配 + mock/integration stub。
  - 已验证：`VIBE_WORK_SANDBOX_MODE=kubernetesOpenSandbox` 下 control-plane 可启动并进入 OpenSandbox SDK create 路径（非 fake id），在无 server 环境下按预期返回统一错误。

---

## Task 6: 文档收口与迁移说明

**Files:**
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/README.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/INDEX.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/modules/control-plane/README.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/modules/control-plane/FLOWS.md`
- Modify: `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/docs/superpowers/specs/2026-05-10-sandbox-runtime-three-mode-unification-design.md`

- [x] **Step 1: 更新启动命令**
  - 给出三模式最小启动命令（含关键 env）。
  - 已更新：`docs/modules/control-plane/README.md` 增加 fake/docker/k8s 三模式启动示例。

- [ ] **Step 2: 更新接口与配置说明**
  - 记录 `sandbox.mode`、旧开关兼容周期、弃用时间点。

- [ ] **Step 3: 更新架构流转图**
  - 明确三模式都走同一业务主链路，只有 gateway 实现差异。

---

## 全量验证清单（合并前必跑）

- [ ] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/control-plane && mvn -q test`
- [ ] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/agent-dialog && pnpm test && pnpm typecheck`
- [ ] `cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/web && pnpm test && pnpm typecheck && pnpm lint`
- [ ] 人工验收：
  1. `fakeSandbox`：能创建项目、进入会话、文件可见、可发消息。
  2. `dockerOpenSandbox`：能真实创建 sandbox、解析 endpoint、SSE 可用。
  3. `kubernetesOpenSandbox`：配置可装配，最小链路可通过 mock/stub。

---

## 里程碑建议

1. **Milestone A（配置与契约）**：完成 Task 1~2。
2. **Milestone B（三模式实现）**：完成 Task 3~4。
3. **Milestone C（验收与文档）**：完成 Task 5~6。

每个里程碑结束后都要给出：

1. 运行命令。
2. 可访问 URL。
3. 你可直接复现的验收步骤。
