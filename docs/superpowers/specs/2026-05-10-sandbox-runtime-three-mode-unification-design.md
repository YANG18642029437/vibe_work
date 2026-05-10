# Sandbox 三模式统一抽象设计（fakeSandbox / dockerOpenSandbox / kubernetesOpenSandbox）

日期：2026-05-10
状态：已废弃，仅作历史背景；当前以 `docs/superpowers/specs/2026-05-10-control-plane-opensandbox-single-mode-design.md` 为准。
关联文档：
- `docs/superpowers/specs/2026-05-06-control-plane-implementation-design.md`
- `docs/superpowers/specs/2026-05-06-java-opensandbox-agent-dialog-requirements-design.md`
- `docs/superpowers/specs/2026-05-08-post-yepanywhere-runtime-closure-design.md`
- `docs/superpowers/specs/2026-05-10-control-plane-opensandbox-single-mode-design.md`

---

> 废弃说明：control-plane 不再区分 `dockerOpenSandbox` / `kubernetesOpenSandbox` 两套真实模式。当前真实运行时统一为 `openSandbox`；Docker/Kubernetes 只属于 OpenSandbox server 的 backend runtime 部署差异。旧模式字符串仅作为兼容别名解析到 `openSandbox`。

## 1. 背景与问题

当前 `control-plane` 只有二选一开关（`vibe-work.fake-sandbox=true/false`），存在三个问题：

1. 模式语义不清晰：无法明确区分 OpenSandbox 的 Docker 运行方式和 Kubernetes 运行方式。
2. 共性能力没有抽象完整：`SandboxGateway` 仅有 `create/getPreview`，生命周期、健康检查、删除、续期等能力无法统一建模。
3. fake 模式可用但“工作空间模拟”不完整：可返回 `workspacePath`，但缺少标准化的 workspace 初始化与一致性行为定义。

目标是把 runtime 明确拆成三种模式，并把共性做成稳定契约，确保每种模式都能跑通完整项目链路。

---

## 2. 目标与范围

### 2.1 目标

统一支持三种 sandbox 运行模式：

1. `fakeSandbox`
2. `dockerOpenSandbox`
3. `kubernetesOpenSandbox`

并保证三种模式都具备完整能力：

1. 创建/恢复项目运行态（project -> session -> sandbox -> agent-dialog session）。
2. 对外返回可用的 `agentDialogPublicBaseUrl`。
3. 支持 workspace 文件链路（至少 list/read 的闭环）。
4. 支持 preview descriptor 获取。
5. 支持单项目单 session、单浏览器接管语义。
6. 支持会话恢复（同 project 复用同一会话状态目录）。

### 2.2 非目标（本轮不做）

1. 不做多项目共享 sandbox。
2. 不做浏览器 token 安全体系。
3. 不做 snapshot/持久卷正式方案（只保留扩展点）。
4. 不引入 OpenSandbox 非官方 SDK 调用路径。

---

## 3. 模式定义

### 3.1 `fakeSandbox`

用途：本地联调与前后端功能验证。
实现：不创建真实容器，直接返回本地 `agent-dialog` 地址，并模拟 sandbox 元数据与工作空间。

### 3.2 `dockerOpenSandbox`

用途：单机 Docker runtime 的真实容器链路。
实现：通过 OpenSandbox 官方 JVM SDK 创建 sandbox（Docker runtime），解析 agent-dialog endpoint，走真实容器会话。

### 3.3 `kubernetesOpenSandbox`

用途：Kubernetes runtime 的真实容器链路。
实现：同样通过 OpenSandbox 官方 JVM SDK，但连接 K8s runtime 对应的 OpenSandbox 服务端配置。

说明：`dockerOpenSandbox` 与 `kubernetesOpenSandbox` 的核心调用路径一致，差异主要在配置与部署运行时，不分叉业务流程。

---

## 4. 共性抽象（核心）

### 4.1 新的统一模式枚举

新增：

- `SandboxMode`（建议放 `control-plane-sandbox-core/domain/enums`）
  - `FAKE_SANDBOX`
  - `DOCKER_OPEN_SANDBOX`
  - `KUBERNETES_OPEN_SANDBOX`

并提供字符串映射（兼容配置）：

- `fakeSandbox`
- `dockerOpenSandbox`
- `kubernetesOpenSandbox`

### 4.2 统一网关契约（建议升级）

当前 `SandboxGateway` 只有 `create/getPreview`，建议扩展为：

1. `create(CreateSandboxRequest)`：创建或首次拉起 sandbox。
2. `inspect(String sandboxId)`：查询当前 sandbox 状态（ready/creating/expired/deleted/failed）。
3. `resolveEndpoint(String sandboxId, int port)`：解析对外 endpoint。
4. `renew(String sandboxId, Duration ttl)`：续期。
5. `delete(String sandboxId)`：删除。
6. `getPreview(PreviewRequest)`：返回 preview descriptor。

说明：即使第一阶段暂不全量调用，也先把契约定齐，避免后续模式扩展反复改接口。

### 4.3 工作空间共性抽象

新增 `WorkspaceProvisioner`（或同等职责组件），统一三模式 workspace 处理规则：

1. 根据 project 计算 workspacePath。
2. 保证目录存在。
3. 可选写入最小引导文件（如 `README.md`），避免 Web 文件面板“空目录误判”。
4. 统一状态目录（`.agent-state`）规则。

---

## 5. 各模式能力矩阵（必须完整）

| 能力 | fakeSandbox | dockerOpenSandbox | kubernetesOpenSandbox |
|---|---|---|---|
| 创建 sandbox | 模拟创建 | OpenSandbox SDK 真实创建 | OpenSandbox SDK 真实创建 |
| inspect 状态 | 模拟状态机 | SDK inspect/getInfo | SDK inspect/getInfo |
| endpoint 解析 | 返回本地 agent-dialog baseUrl | SDK getEndpoint | SDK getEndpoint |
| workspace 路径 | 本地路径 | 容器内路径 | 容器内路径 |
| workspace 初始化 | 本地 provisioner | 容器内初始目录约定 + provision 元数据 | 同 Docker |
| preview descriptor | 本地端口拼接 | sandbox endpoint 解析 | sandbox endpoint 解析 |
| session restore | 通过 `.agent-state` 恢复 | 通过容器内 `.agent-state` 恢复 | 同 Docker |
| 单浏览器接管 | 支持 | 支持 | 支持 |
| 错误回传 | 本地错误映射 | SDK 异常映射 | SDK 异常映射 |

---

## 6. 配置方案（替代 boolean 开关）

将：

- `vibe-work.fake-sandbox: true/false`

升级为：

```yaml
vibe-work:
  sandbox:
    mode: ${VIBE_WORK_SANDBOX_MODE:fakeSandbox}
    fake:
      agent-dialog-base-url: ${AGENT_DIALOG_BASE_URL:http://127.0.0.1:8787}
      preview-port: ${VIBE_WORK_PREVIEW_PORT:0}
    docker-opensandbox:
      base-url: ${OPEN_SANDBOX_BASE_URL:http://127.0.0.1:8081}
      api-key: ${OPEN_SANDBOX_API_KEY:}
      use-server-proxy: ${OPEN_SANDBOX_USE_SERVER_PROXY:false}
      sandbox-image: ${AGENT_DIALOG_IMAGE:sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2}
      startup-command: ${OPEN_SANDBOX_STARTUP_COMMAND:}
      codex-sandbox-mode: ${OPEN_SANDBOX_CODEX_SANDBOX_MODE:danger-full-access}
      agent-dialog-port: ${AGENT_DIALOG_PORT:8787}
      sandbox-timeout-seconds: ${OPEN_SANDBOX_SANDBOX_TIMEOUT_SECONDS:3600}
      resource-cpu: ${OPEN_SANDBOX_RESOURCE_CPU:1000m}
      resource-memory: ${OPEN_SANDBOX_RESOURCE_MEMORY:1Gi}
      openai-api-key: ${OPENAI_API_KEY:}
      openai-base-url: ${OPENAI_BASE_URL:}
    kubernetes-opensandbox:
      base-url: ${K8S_OPEN_SANDBOX_BASE_URL:}
      api-key: ${K8S_OPEN_SANDBOX_API_KEY:}
      use-server-proxy: ${K8S_OPEN_SANDBOX_USE_SERVER_PROXY:true}
      sandbox-image: ${K8S_AGENT_DIALOG_IMAGE:sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2}
      startup-command: ${K8S_OPEN_SANDBOX_STARTUP_COMMAND:}
      codex-sandbox-mode: ${K8S_OPEN_SANDBOX_CODEX_SANDBOX_MODE:danger-full-access}
      agent-dialog-port: ${K8S_AGENT_DIALOG_PORT:8787}
      sandbox-timeout-seconds: ${K8S_OPEN_SANDBOX_SANDBOX_TIMEOUT_SECONDS:3600}
      resource-cpu: ${K8S_OPEN_SANDBOX_RESOURCE_CPU:1000m}
      resource-memory: ${K8S_OPEN_SANDBOX_RESOURCE_MEMORY:1Gi}
      openai-api-key: ${OPENAI_API_KEY:}
      openai-base-url: ${OPENAI_BASE_URL:}
```

兼容策略：

1. 保留 `VIBE_WORK_FAKE_SANDBOX` 过渡一版（仅兼容，不再推荐）。
2. 若同时配置新旧开关，以 `VIBE_WORK_SANDBOX_MODE` 优先。

---

## 7. 模块与代码组织建议

在不破坏现有模块边界前提下落地：

1. `control-plane-sandbox-core`
   - 新增 `SandboxMode` 枚举。
   - 扩展 `SandboxGateway` 契约。
   - 新增 `WorkspaceProvisioner` 接口与默认实现。

2. `control-plane-opensandbox`
   - 抽 `AbstractOpenSandboxGateway`（共享 create/inspect/endpoint/preview/异常映射）。
   - 两个实现类：
     - `DockerOpenSandboxGateway`
     - `KubernetesOpenSandboxGateway`
   - 各自读取对应 properties。

3. `control-plane-app`
   - `ControlPlaneBeans` 改为按 `SandboxMode` 选择实现，不再 boolean 分支。
   - 统一 workspaceRoot/stateRoot 选择逻辑：根据 mode 取值。

4. `fakeSandbox`
   - 保持在 `sandbox-core` 或独立子包均可，但需补齐 workspace 模拟能力。

---

## 8. Fake 模式“可模拟工作空间”具体方案

你的问题是“fakeSandbox 能不能模拟工作空间”，结论是：可以，而且应作为标准能力。

落地规则：

1. workspace 根目录采用现有本地根（如 `/tmp/vibe-work-web-projects`）。
2. `createOrGetSession` 时确保：
   - 创建 `workspacePath`；
   - 创建 `.agent-state` 对应目录；
   - 如目录为空，写入最小引导文件（可配置开关）。
3. Web 文件面板读取不到文件时，不应因为 fake 模式导致误判；默认至少能看到引导文件。
4. 该行为写入文档并作为 fake 验收项。

---

## 9. 运行流程（统一）

```mermaid
flowchart LR
  A["Web: POST /projects/{id}/session"] --> B["control-plane ProjectService"]
  B --> C{"sandbox mode"}
  C -->|"fakeSandbox"| D["FakeSandboxGateway.create"]
  C -->|"dockerOpenSandbox"| E["DockerOpenSandboxGateway.create (OpenSandbox SDK)"]
  C -->|"kubernetesOpenSandbox"| F["KubernetesOpenSandboxGateway.create (OpenSandbox SDK)"]
  D --> G["SandboxInstance + workspacePath + endpoint"]
  E --> G
  F --> G
  G --> H["AgentDialogClient.createSession"]
  H --> I["返回 ProjectSessionView + agentDialogPublicBaseUrl"]
```

---

## 10. 分阶段实施计划（可直接执行）

### Phase A：模式与配置抽象（不改业务语义）

1. 新增 `SandboxMode` 与配置绑定对象。
2. `ControlPlaneBeans` 改为 `mode` 选择实现。
3. 保留旧开关兼容，默认值仍为 `fakeSandbox`。

验收：
- 启动时日志明确打印当前 mode；
- 三种 mode 都能成功装配对应 gateway bean。

### Phase B：网关契约补齐与 OpenSandbox 双实现

1. 扩展 `SandboxGateway` 契约。
2. 提炼 `AbstractOpenSandboxGateway` 公共逻辑。
3. 实现 Docker/K8s 两个 gateway，配置独立。

验收：
- `dockerOpenSandbox` 模式可创建 session 并拿到 endpoint；
- `kubernetesOpenSandbox` 在无真实环境时至少通过 mock/integration stub。

### Phase C：Fake workspace 模拟补齐

1. 引入 `WorkspaceProvisioner`。
2. fake 模式创建 session 时自动创建目录与基础文件。
3. 确保 `.agent-state` 恢复链路可用。

验收：
- fake 模式进入工作台后文件面板可见基础文件；
- 发送消息后刷新仍可恢复同一 session。

### Phase D：统一验收脚本与文档收口

1. smoke 脚本增加 `VIBE_WORK_SANDBOX_MODE` 参数化。
2. README 增加三模式启动说明。
3. 迁移完成后标记旧 boolean 配置为 deprecated。

验收：
- 三模式都能按文档命令执行；
- 文档、配置、代码命名一致。

---

## 11. 风险与回滚

主要风险：

1. 配置项增多导致启动错误。
2. OpenSandbox Docker/K8s 配置复制后产生不一致。
3. 网关接口扩展导致调用方改造范围扩大。

控制策略：

1. 先做配置兼容（旧开关可回退）。
2. 先引入新接口默认实现，再逐步切调用点。
3. 每个 phase 保持可编译、可启动、可 smoke。

回滚策略：

1. 将 `VIBE_WORK_SANDBOX_MODE` 切回 `fakeSandbox`。
2. 保留旧 `VIBE_WORK_FAKE_SANDBOX=true` 兜底一版。

---

## 12. 你可直接评审的关键点

请你重点看这 5 个决策是否同意：

1. 是否同意用 `vibe-work.sandbox.mode` 替代 boolean 开关。
2. 是否同意 `SandboxGateway` 扩展为完整生命周期契约。
3. 是否同意 `dockerOpenSandbox/kubernetesOpenSandbox` 共用一套 OpenSandbox SDK 逻辑，仅配置分流。
4. 是否同意 fake 模式默认创建 workspace 基础文件，避免“空文件面板”。
5. 是否同意按 Phase A-D 逐步落地，而不是一次性重构。
