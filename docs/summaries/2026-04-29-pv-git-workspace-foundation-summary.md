# PV + Git 工作空间基础闭环总结

日期：2026-04-29

## 本阶段目标

把工作空间从 sandbox 临时盘升级为 `project 级 PVC + Git 初始化` 的最小可用闭环，确保同一项目在 sandbox 重建后文件可延续。

## 已完成

1. sandbox 创建链路已支持 `workspaceKey`（由 `projectId` 透传）。
2. K8s 网关已实现 PVC 保障与挂载：
   - 根据 `workspaceKey` 归一化生成 `vw-ws-*` claim。
   - 若 PVC 不存在则自动创建。
   - Pod 创建改为 manifest `apply`，并挂载 PVC 到 `/workspace`。
3. sandbox 元数据已记录 `workspace_claim`：
   - 数据库新增 migration `V2__add_workspace_claim_to_sandboxes.sql`。
   - `SandboxEntity` 新增 `workspaceClaim` 字段。
4. `TaskExecutionBiz` 在“新建 sandbox”场景新增 git bootstrap（best-effort）：
   - `git init -b main`（仓库不存在时）
   - `git config user.name/user.email`
   - 生成基础 `.gitignore`
5. runtime-agent 镜像已安装 `git`，确保 bootstrap 命令可执行。

## 验证记录

已执行：

```bash
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：

- `control-plane-java`：测试通过（11 tests），构建通过。
- `web`：测试通过（14 tests），构建通过。
- `git diff --check`：通过。

额外 K8s smoke（本机 Docker + 本地集群）：

- 启动临时 control-plane：`CONTROL_PLANE_PORT=8341 java -jar control-plane-app-0.1.0.jar`
- 同一项目连续执行两次 task：
  1. task1 写入 `persist.txt`
  2. task2 读取 `persist.txt`
- 关键结果：
  - `workspaceClaim1 == workspaceClaim2`（同项目复用同一 PVC）
  - 第二次 `stdoutMatched=true`（跨 sandbox 读取到第一次写入内容）

## 本阶段新增文档

- 设计：`docs/superpowers/specs/2026-04-29-pv-git-workspace-foundation-design.md`
- 计划：`docs/superpowers/plans/2026-04-29-pv-git-workspace-foundation.md`
- 总结：当前文档

## 下一步建议

1. 增加 K8s smoke：同一项目两次任务执行验证 PVC 文件复用。
2. 增加 Git 阶段能力：任务阶段 commit、状态回写与 push 失败可恢复记录。
3. 增加 workspace 管理 API：删除、重命名、目录创建与快照。
