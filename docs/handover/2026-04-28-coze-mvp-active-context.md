# Coze MVP 接手上下文（活跃）

日期：2026-04-28  
分支：`codex/coze-mvp-foundation`  
目标：把 `vibe_work` 推进到 Coze 风格最小闭环（创建 sandbox -> 文件操作 -> 命令执行 -> 日志读取 -> 销毁 sandbox）

## 一、当前进度

### 已完成

1. 创建开发分支：`codex/coze-mvp-foundation`。
2. 创建 5 分钟线程心跳自动化：
   - automation id：`vibe-work-5`
   - 作用：每 5 分钟回看当前目标是否完成，未完成则继续推进并更新接手文档。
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

### 下一步（可选增强，不影响当前闭环）

1. 为 `control-plane` 增加自动 GC（按 `ttlSeconds` 定时清理长时间未销毁的 sandbox）。
2. 增加持久化 sandbox 映射（当前为内存态，重启后丢失，属 MVP 可接受行为）。
3. 补充最小集成测试（针对 `POST /sandboxes` 和 `POST /sandboxes/:id/exec`）。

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

1. 当前 sandbox 生命周期由内存记录管理，control-plane 重启后会丢失映射（符合 MVP 预期，后续可改为持久化）。
2. 路径防护为“绝对路径 + 相对路径约束”的最小实现，未做 symlink 级别强化。
3. k8s proxy 路径在不同发行版/网关配置下可能有行为差异；当前已做多路径回退，但仍建议在目标集群做一次 smoke test。

## 六、完成定义（本轮）

1. `runtime-agent` 单测与构建已通过（Go SDK 路径来自 `dev` 目录）。
2. `control-plane` 可启动并通过 kube-apiserver proxy 成功调用 runtime-agent。
3. `examples/demo.sh` 已完整跑通创建/写文件/执行命令/日志/销毁。
4. 文档可让新会话直接接手，无需重新调研上下文。
