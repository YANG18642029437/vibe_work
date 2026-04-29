# PV + Git 工作空间基础闭环设计

日期：2026-04-29

## 背景

当前工作空间写入主要依赖 sandbox Pod 内 `/workspace`，当 sandbox 被 TTL 回收后，文件生命周期结束，无法满足长期连续开发体验。

用户明确要求采用 `PV + Git` 方案，因此本阶段目标是把“任务执行临时盘”升级成“项目级可复用工作空间 + Git 仓库基础能力”。

## 目标

1. K8s sandbox 创建时挂载项目级 PVC 到 `/workspace`。
2. 同一 `projectId` 的不同 task/sandbox 复用同一 PVC。
3. sandbox 启动后自动完成 Git 基础初始化（`git init` + 基础 user config）。
4. 不改变现有 AI 对话和任务执行 API 主路径。

## 非目标

1. 本阶段不实现完整 Git Flow（branch 策略、自动 PR、冲突处理）。
2. 不实现远端 Git 凭据托管（token/ssh key 管理）。
3. 不实现多 workspace mount 或跨 namespace 共享卷治理。

## 方案

## 1) sandbox 增加 project workspaceKey 入参

- `TaskExecutionBiz` 在创建 sandbox 时传入 `task.projectId` 作为 `workspaceKey`。
- `SandboxService` / `SandboxGateway` 增加 `createSandbox(image, ttlSeconds, workspaceKey)`。

## 2) KubectlSandboxGateway 增加 PVC 保障与 Pod 挂载

### PVC 命名

- 规则：`vw-ws-<normalizedWorkspaceKey>`
- `workspaceKey` 归一化到 DNS-1123（小写、`a-z0-9-`，最大长度限制）。
- 如果 `workspaceKey` 为空，回退 `sandboxId` 生成临时 claim 名。

### PVC 存在性保障

- 先 `kubectl get pvc <claim>` 检查。
- 不存在时 `kubectl apply -f -` 创建 `PersistentVolumeClaim`：
  - accessModes: `ReadWriteOnce`
  - resources.requests.storage: `${WORKSPACE_PVC_SIZE}`
  - storageClassName: `${WORKSPACE_PVC_STORAGE_CLASS}`（为空则不显式设置）

### Pod 创建方式

- 使用 `kubectl apply -f -` 提交 Pod manifest（替代仅 `kubectl run`）：
  - 挂载 PVC 到 `/workspace`
  - 保留 runtime-agent 端口、标签、环境变量

## 3) sandbox 元数据补充

- `vw_sandboxes` 新增 `workspace_claim` 字段，记录 sandbox 绑定的 PVC。
- `SandboxEntity` 增加 `workspaceClaim`，状态接口返回该字段。

## 4) Git 基础初始化

在 `TaskExecutionBiz.executeTaskCommand` 中，当且仅当“本次创建了新 sandbox”时执行 bootstrap：

1. `git init -b main`（若未初始化）
2. 设置本地仓库 user:
   - `git config user.name vibe-work-bot`
   - `git config user.email vibe-work-bot@local`
3. 确保 `.gitignore` 至少包含 `.pi-bot/` 和 `.env`

失败策略：

- bootstrap 异常不阻断主执行链路，但记录 `runtime_output` 事件，便于后续定位。

## 5) runtime-agent 镜像

- 在 `apps/runtime-agent/Dockerfile` 最终镜像安装 `git`，保障 sandbox 内 git 命令可用。

## 配置

新增 `.env` / `application.yml` 配置：

- `WORKSPACE_PVC_SIZE`（默认 `5Gi`）
- `WORKSPACE_PVC_STORAGE_CLASS`（默认空，使用集群默认 StorageClass）

## 测试与验证

1. Java 单测：
   - `TaskExecutionBiz` 在创建 sandbox 时会触发 git bootstrap runtime 调用。
2. 构建/回归：
   - `pnpm run test:control-plane-java`
   - `pnpm run build:control-plane-java`
3. K8s smoke（本地）：
   - 连续两次在同一 project 下运行任务，确认 PVC 名一致且文件可复用。

## 验收标准

1. 同一项目二次创建 sandbox 时，工作空间文件可延续。
2. sandbox 内存在 `.git`，且 `git config user.name` 可读。
3. API 主路径不变，前端无需改动即可受益于持久化工作空间。
