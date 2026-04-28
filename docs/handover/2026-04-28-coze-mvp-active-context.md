# Coze MVP 接手上下文（活跃）

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`  
目标：把 `vibe_work` 推进到 Coze 风格最小闭环（创建 sandbox -> 文件操作 -> 命令执行 -> 日志读取 -> 销毁 sandbox）

## 一、当前进度

### 已完成

1. 创建开发分支：`codex/coze-mvp-foundation`。
2. 创建 5 分钟线程心跳自动化：
   - automation id：`vibe-work-agent`
   - 名称：`vibe_work 主监督 Agent 心跳`
   - 作用：配置为每 5 分钟回看当前目标是否完成，未完成则继续推进并更新设计文档、执行 plan、总结文档和接手文档。
   - 当前验证：已通过 Codex app 渲染 automation card，并在当前线程执行等价 dry run；下一次实际 heartbeat 触发后继续记录触发时间和动作。
3. 落地 `runtime-agent`（Go）骨架：
   - 路由：`GET /healthz`
   - 路由：`POST /files/write`
   - 路由：`GET /files/read`
   - 路由：`GET /files/list`
   - 路由：`POST /exec`
   - 路由：`GET /logs`
   - 关键能力：路径限制在 workspace、命令超时、输出截断、内存日志队列
4. 落地 `control-plane`（TypeScript + Fastify）骨架：
   - `POST /sandboxes`
   - `GET /sandboxes/:id`
   - `DELETE /sandboxes/:id`
   - `POST /sandboxes/:id/files/write`
   - `GET /sandboxes/:id/files/read`
   - `GET /sandboxes/:id/files/list`
   - `POST /sandboxes/:id/exec`
   - `GET /sandboxes/:id/logs`
5. 增加部署与演示资源：
   - `deploy/k8s/namespace.yaml`
   - `deploy/k8s/sandbox-pod-example.yaml`
   - `examples/demo.sh`
6. 已更新目录规则文档：
   - `AGENTS.md`
   - `README.md`

7. 已完成首轮可运行验证：
   - `pnpm install` 成功
   - `pnpm --filter @vibe-work/control-plane build` 成功
   - `go test ./...`（`apps/runtime-agent`）通过
   - `go build ./...`（`apps/runtime-agent`）通过
   - `docker build -t vibe-work-runtime-agent:local .`（`apps/runtime-agent`）成功
8. 已修复本地 k8s 网络连通阻塞：
   - 控制面不再通过 `NodePort + 127.0.0.1` 访问 runtime-agent
   - 改为通过 `kube-apiserver proxy` 访问 sandbox 内 runtime-agent
   - 并增加 `pod/service` 多路径回退，提升不同本地集群实现下的兼容性
9. `examples/demo.sh` 已在本地跑通完整闭环：
   - create sandbox -> write file -> exec -> logs -> delete sandbox
10. 已建立主监督 Agent 与交付治理文档闭环：
   - 设计文档：`docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
   - plan 索引：`docs/superpowers/plans/README.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-agent-supervision-governance.md`
   - 总结文档：`docs/summaries/2026-04-28-agent-supervision-governance-summary.md`
   - summary 索引：`docs/summaries/README.md`
11. 已为 `control-plane` 增加 sandbox TTL 自动 GC：
   - 设计文档：`docs/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-control-plane-ttl-gc.md`
   - 总结文档：`docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
   - 关键能力：按 `createdAt + ttlSeconds` 自动删除过期 sandbox；删除失败时保留记录等待下一轮重试。
   - 已修复创建失败 orphan 风险：Pod/Service 已创建但 readiness 失败时，会 best-effort 清理已创建资源。
12. 已使用 Browser Use 观察 Coze Code 首页，并形成 Coze 风格目标路线图：
   - 观察记录：`docs/research/2026-04-28-coze-code-home-observation.md`
   - 设计文档：`docs/superpowers/specs/2026-04-28-coze-style-roadmap-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-coze-style-roadmap.md`
   - 总结文档：`docs/summaries/2026-04-28-coze-style-roadmap-summary.md`
   - 下一阶段：项目/任务账本 API。
13. 已为 `control-plane` 增加 Project / Task 账本 API：
   - 设计文档：`docs/superpowers/specs/2026-04-28-project-task-ledger-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-project-task-ledger.md`
   - 总结文档：`docs/summaries/2026-04-28-project-task-ledger-summary.md`
   - API：`POST /projects`、`GET /projects`、`GET /projects/:id`、`POST /projects/:id/tasks`、`GET /projects/:id/tasks`、`GET /tasks/:id`
   - 测试：control-plane 当前 `tests 11 / pass 11`。
14. 已为 `control-plane` 增加 Task 执行元数据 API：
   - 设计文档：`docs/superpowers/specs/2026-04-28-task-execution-metadata-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-task-execution-metadata.md`
   - 总结文档：`docs/summaries/2026-04-28-task-execution-metadata-summary.md`
   - API：`PATCH /tasks/:id`
   - 可更新字段：`status`、`planPath`、`summaryPath`、`sandboxId`、`verificationStatus`、`commitHash`
   - 测试：control-plane 当前 `tests 17 / pass 17`。
15. 已为 `control-plane` 增加 Task 最小命令执行编排：
   - 设计文档：`docs/superpowers/specs/2026-04-28-task-run-command-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-task-run-command.md`
   - 总结文档：`docs/summaries/2026-04-28-task-run-command-summary.md`
   - API：`POST /tasks/:id/run-command`
   - 关键能力：创建或复用 sandbox，调用 runtime-agent `/exec`，按 `exitCode` 回写 task `status` 和 `verificationStatus`。
   - 测试：control-plane 当前 `tests 23 / pass 23`。
   - K8s smoke：已通过真实 runtime-agent 镜像执行 `printf hello-from-task` 并删除 sandbox。
16. 已为 `control-plane` 增加 Task 执行日志快照 API：
   - 设计文档：`docs/superpowers/specs/2026-04-28-task-logs-snapshot-design.md`
   - 执行 plan：`docs/superpowers/plans/2026-04-28-task-logs-snapshot.md`
   - 总结文档：`docs/summaries/2026-04-28-task-logs-snapshot-summary.md`
   - API：`GET /tasks/:id/logs`
   - 关键能力：按 task 的 `sandboxId` 读取 runtime-agent `/logs`，支持 `limit`，并处理未绑定 sandbox。
   - 测试：control-plane 当前 `tests 27 / pass 27`。
   - K8s smoke：已通过真实 runtime-agent 镜像执行 `printf hello-log-snapshot`，再通过 task logs API 读到对应 exec 日志并删除 sandbox。

### 最近一次主监督 Agent dry run

日期：2026-04-28

说明：Codex automation 工具当前提供创建、更新、查看和删除能力，没有暴露单独的“立即运行一次”动作。本轮已通过 `view` 确认 `vibe-work-agent` 自动化可被 app 渲染，并在当前线程手动执行同等心跳检查流程：

1. 读取 `AGENTS.md`。
2. 读取 `README.md`。
3. 扫描 `docs/superpowers/`、`docs/handover/`、`docs/summaries/`。
4. 执行 `git status --short -uall`。

结果：心跳检查流程可以完整执行；当前未提交变更均为本轮新增或更新的治理文档。

### 子智能体复核记录

日期：2026-04-28

只读子智能体已复核本轮治理文档，发现并已处理以下问题：

1. 强化执行链路代码变更必须执行 Docker 或 K8s 级验证的规则。
2. 调整 automation 状态表述，避免把 card 渲染检查误写成已观察实际 heartbeat 触发。
3. 在 `AGENTS.md` 中固化设计、plan、summary、测试和 handover 闭环。
4. 使用 `git status --short -uall` 记录未跟踪文件明细，并新增 `docs/superpowers/plans/README.md` 索引。

### 阶段提交与推送规则

日期：2026-04-28

用户新增要求：每个阶段完成之后都要提交并 push 代码。

当前规则已固化到：

- `AGENTS.md`
- `docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
- `docs/superpowers/plans/2026-04-28-agent-supervision-governance.md`
- `docs/summaries/2026-04-28-agent-supervision-governance-summary.md`

本阶段完成验证后，需要执行：

```bash
git add AGENTS.md README.md docs/handover/2026-04-28-coze-mvp-active-context.md docs/handover/README.md docs/summaries/2026-04-28-agent-supervision-governance-summary.md docs/summaries/README.md docs/superpowers/plans/2026-04-28-agent-supervision-governance.md docs/superpowers/plans/README.md docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md
git commit -m "docs: add agent supervision governance"
git push origin codex/coze-mvp-foundation
```

### 用户最终验收规则

日期：2026-04-28

用户明确要求：

- 需要一个 Agent 按规范制定计划并完成需求。
- 用户只需要最后校验结果。
- 最终目标是达到 Coze Code/Coze Coding 那种效果。
- 如对 Coze 的实现和体验不清楚，直接用 Browser Use 打开 `https://code.coze.cn/home` 观察。

当前已执行：

- 更新 `vibe-work-agent` heartbeat automation prompt。
- 更新 `AGENTS.md`。
- 更新 `docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`。

### 最近一次验证

日期：2026-04-28

本阶段验证 `control-plane` Task 执行日志快照 API：

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：exit code 0，`tests 27`、`pass 27`、`fail 0`。

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：exit code 0，`tsc -p tsconfig.json` 执行成功。

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

结果：exit code 0，镜像 `vibe-work-runtime-agent:local` 构建成功。

Task logs snapshot K8s smoke test：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=0 pnpm --filter @vibe-work/control-plane start
```

随后通过 HTTP 创建 project、task，调用 `POST /tasks/:id/run-command`：

```json
{
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 120,
  "timeoutMs": 5000,
  "command": "printf hello-log-snapshot"
}
```

再调用 `GET /tasks/:id/logs?limit=5`。结果：exit code 0，返回 `task.status=succeeded`、`verificationStatus=passed`、`execution.stdout=hello-log-snapshot`、`logsTotal=1`、`hasExecLog=true`；生成 sandbox `9fabc5d8`，随后 `DELETE /sandboxes/9fabc5d8` 返回 `deleted=true`。

```bash
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

结果：exit code 0，create -> write -> exec -> logs -> delete 全链路通过。

TTL GC K8s smoke test：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=1000 pnpm --filter @vibe-work/control-plane start
curl -sS -X POST http://127.0.0.1:8337/sandboxes \
  -H 'content-type: application/json' \
  -d '{"image":"vibe-work-runtime-agent:local","ttlSeconds":1}'
```

结果：等待 GC 后再次查询 sandbox 返回 404 / `SANDBOX_NOT_FOUND`；control-plane 日志记录 `scanned=1 expired=1 deleted=1 failed=0`。

### 下一步（可选增强，不影响当前闭环）

1. 增加 Task 工作区文件快照 API：按 task 读取绑定 sandbox 的文件列表和指定文件内容。
2. 增加持久化 sandbox / project / task 映射（当前为内存态，重启后丢失，属 MVP 可接受行为）。
3. 补充 control-plane 最小集成测试（针对 `POST /sandboxes` 和 `POST /sandboxes/:id/exec`）。
4. 增加 namespace 中历史 sandbox 的 label/annotation 扫描，清理 control-plane 重启后遗留的 sandbox。

## 二、重点约束

1. 用户要求：全程自主决策推进，不等待额外确认。
2. 用户要求：文档必须可中断接手，新的 chat 能快速接上。
3. 用户提醒：Go SDK 在 `dev` 目录。
   - 已确认存在：`/Users/yangyongxiang/Desktop/dev/go1.22.9/bin/go`
   - 文档与命令需显式支持该路径。

## 三、仓库关键路径

- `apps/control-plane/`
- `apps/runtime-agent/`
- `deploy/k8s/`
- `examples/demo.sh`
- `docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
- `docs/summaries/2026-04-28-coze-style-roadmap-summary.md`
- `docs/summaries/2026-04-28-project-task-ledger-summary.md`
- `docs/summaries/2026-04-28-task-run-command-summary.md`
- `docs/summaries/2026-04-28-task-logs-snapshot-summary.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`

## 四、建议接手动作（命令）

在仓库根目录执行：

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
```

### 1) 安装 Node 依赖

```bash
pnpm install
```

### 2) 使用 dev 目录 Go SDK 进行测试/构建

```bash
export PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH"
go version
go test ./...   # 在 apps/runtime-agent 目录执行
```

### 3) 构建 runtime-agent 镜像（本地）

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

### 4) 启动 control-plane

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
CONTROL_PLANE_PORT=8337 pnpm --filter @vibe-work/control-plane start
```

### 5) 执行端到端 demo

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

## 五、已知风险

1. 当前 sandbox 生命周期由内存记录管理，control-plane 重启后会丢失映射；TTL GC 只能清理内存中可见的 sandbox（符合 MVP 预期，后续可改为持久化或 K8s label 扫描）。创建阶段 readiness 失败已做 best-effort cleanup，但如果 cleanup 本身失败，仍需人工或后续 K8s label 扫描兜底。
2. 路径防护为“绝对路径 + 相对路径约束”的最小实现，未做 symlink 级别强化。
3. k8s proxy 路径在不同发行版/网关配置下可能有行为差异；当前已做多路径回退，但仍建议在目标集群做一次 smoke test。

## 六、完成定义（本轮）

1. `runtime-agent` 单测与构建已通过（Go SDK 路径来自 `dev` 目录）。
2. `control-plane` 可启动并通过 kube-apiserver proxy 成功调用 runtime-agent。
3. `examples/demo.sh` 已完整跑通创建/写文件/执行命令/日志/销毁。
4. 文档可让新会话直接接手，无需重新调研上下文。
