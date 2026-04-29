# PV + Git 工作空间基础闭环 Implementation Plan

> 目标：把项目工作空间从 sandbox 临时盘升级到 `PVC 持久化 + Git 初始化` 最小闭环。

## Task 1: 配置与模型扩展

**Files**

- Modify: `apps/control-plane-java/control-plane-common/src/main/java/com/vibework/controlplane/config/VibeWorkProperties.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/resources/application.yml`
- Modify: `.env.example`

- [x] 新增 `workspacePvcSize`、`workspacePvcStorageClass` 配置项。
- [x] 接入 `.env` 变量映射。

## Task 2: Sandbox 接口升级（传入 workspaceKey）

**Files**

- Modify: `apps/control-plane-java/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/service/SandboxService.java`
- Modify: `apps/control-plane-java/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/SandboxGateway.java`
- Modify: `apps/control-plane-java/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/service/impl/SandboxServiceImpl.java`
- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/biz/TaskExecutionBiz.java`

- [x] 新增 `createSandbox(image, ttlSeconds, workspaceKey)`。
- [x] `TaskExecutionBiz` 创建 sandbox 时传 `task.projectId`。

## Task 3: K8s PVC 挂载实现

**Files**

- Modify: `apps/control-plane-java/control-plane-k8s/src/main/java/com/vibework/controlplane/k8s/KubectlSandboxGateway.java`

- [x] 增加 workspace claim 命名与归一化逻辑。
- [x] 增加 PVC 存在性检查与按需创建。
- [x] Pod 创建改为 manifest apply，并挂载 PVC 到 `/workspace`。

## Task 4: sandbox 元数据补充

**Files**

- Modify: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V1__init_control_plane_schema.sql`（仅新增列建议改为新 migration）
- Create: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/resources/db/migration/V2__add_workspace_claim_to_sandboxes.sql`
- Modify: `apps/control-plane-java/control-plane-postgres-mybatis/src/main/java/com/vibework/controlplane/domain/entity/SandboxEntity.java`

- [x] 增加 `workspace_claim` 字段。
- [x] `SandboxEntity` 映射字段并由网关回填。

## Task 5: Git bootstrap 与镜像支持

**Files**

- Modify: `apps/control-plane-java/control-plane-app/src/main/java/com/vibework/controlplane/biz/TaskExecutionBiz.java`
- Modify: `apps/runtime-agent/Dockerfile`

- [x] 新建 sandbox 后执行 git 初始化 bootstrap（best-effort）。
- [x] runtime-agent 镜像安装 `git`。

## Task 6: 测试、文档、提交推送

**Files**

- Create: `apps/control-plane-java/control-plane-app/src/test/java/com/vibework/controlplane/biz/TaskExecutionBizTest.java`
- Modify: `README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-pv-git-workspace-foundation-summary.md`

- [x] 新增单测覆盖 git bootstrap 调用。
- [x] 执行：
  - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
  - `bash ./scripts/with-env.sh pnpm run build:control-plane-java`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build`
  - `git diff --check`
- [x] 更新总结与 handover。
- [ ] `git commit` + `git push` 当前分支。
