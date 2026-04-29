# Control Plane Sandbox TTL GC 设计

日期：2026-04-28

## 背景

当前 `control-plane` 在创建 sandbox 时已经接收 `ttlSeconds`，并把 TTL 写入 Pod annotation 与内存 `SandboxRecord`。但控制面不会主动清理过期 sandbox。如果调用方忘记执行 `DELETE /sandboxes/:id`，Pod、Service 和内存记录会一直存在。

本阶段目标是在不引入数据库、任务队列或复杂调度器的前提下，为 MVP 增加一个控制面内置的自动 GC：按固定间隔扫描内存记录，删除超过 TTL 的 sandbox。

## 目标

1. `control-plane` 后台定时扫描内存中的 sandbox 记录。
2. 当 `createdAt + ttlSeconds` 小于等于当前时间时，调用现有 `deleteSandbox` 删除 K8s Service 和 Pod。
3. 删除成功后从 `SandboxStore` 移除记录。
4. 删除失败时保留记录，等待下一轮 GC 重试。
5. sandbox 创建过程中如果 Pod/Service 已创建但 readiness 失败，必须 best-effort 清理已创建资源，避免产生调用方无法删除、GC 也扫描不到的 orphan。
6. 增加可测试的纯逻辑和最小 Node 测试脚本。
7. 在 summary 和 handover 中记录测试结果、限制和下一步。

## 非目标

- 不引入持久化存储。
- 不实现分布式锁。
- 不实现 K8s controller 或 CRD。
- 不实现复杂状态机。
- 不清理控制面重启前创建但内存中已丢失的 sandbox。

## 方案选择

### 方案 A：控制面内存定时 GC（本阶段采用）

在 `buildServer` 中创建 `SandboxGarbageCollector`，Fastify ready 后启动 `setInterval`，close 时停止。GC 使用现有 `SandboxStore` 和 `K8sSandboxManager`，只处理内存中可见的 sandbox。

优点：实现小、符合当前 MVP 的内存态边界、容易单测。  
缺点：control-plane 重启后无法发现历史 sandbox。

### 方案 B：K8s label/annotation 扫描 GC

控制面定时 list namespace 中带 `app=vibe-work-sandbox` 的 Pod，根据 annotation 判断过期并清理。

优点：控制面重启后仍可清理旧 sandbox。  
缺点：需要增加 K8s list 权限和更多错误处理，本阶段范围偏大。

### 方案 C：K8s TTL controller

把 sandbox 改成 Job 或引入自定义 controller。

优点：更接近生产方案。  
缺点：超出当前 Pod 原生 MVP 范围。

本阶段采用方案 A。

## 架构设计

新增 `apps/control-plane/src/gc.ts`，负责：

- 判断单个 `SandboxRecord` 是否过期。
- 扫描 `SandboxStore` 中的记录。
- 调用 `deleteSandbox` 删除过期 sandbox。
- 删除成功后移除 store 记录。
- 返回本轮 GC 统计，方便测试和日志观察。

`SandboxStore` 增加只读列表能力：

```ts
list(): SandboxRecord[]
```

`AppConfig` 增加：

```ts
sandboxGcIntervalMs: number
```

环境变量：

```text
SANDBOX_GC_INTERVAL_MS
```

默认值为 `60000`。当配置小于等于 `0` 时，禁用后台定时 GC，便于测试或临时排障。

## 数据流

```text
control-plane start
  -> buildServer 创建 SandboxStore
  -> buildServer 创建 SandboxGarbageCollector
  -> Fastify ready 后 start()
  -> 每 SANDBOX_GC_INTERVAL_MS 执行 runOnce()
  -> store.list()
  -> isSandboxExpired(record, now)
  -> manager.deleteSandbox(record)
  -> 删除成功 store.remove(record.sandboxId)
  -> 删除失败记录日志并保留 record
```

## 错误处理

- 单个 sandbox 删除失败不影响本轮继续清理其他 sandbox。
- 删除失败的 sandbox 保留在 `SandboxStore` 中，下一轮继续尝试。
- 创建 sandbox 时 readiness 失败会触发 best-effort cleanup：清理成功时保留原始 readiness 错误；清理失败时返回 `SANDBOX_CREATE_FAILED` 并包含 cleanup 失败信息。
- GC 日志使用 Fastify logger，不向外新增 API。
- GC 不改变手动 `DELETE /sandboxes/:id` 的响应行为。

## 测试策略

新增 control-plane 测试脚本：

```bash
pnpm --filter @vibe-work/control-plane test
```

测试使用 Node 内置 `node:test` 和 `tsx`，不连接 K8s：

1. `isSandboxExpired` 能正确识别未过期和已过期记录。
2. `runSandboxGarbageCollection` 会删除过期记录并保留未过期记录。
3. 删除失败时，失败记录保留，统计中记录失败数量。
4. `createSandbox` 在 readiness 失败时会清理已创建的 sandbox 资源。

本阶段是 control-plane 生命周期增强，涉及 sandbox 执行链路但不改变 runtime-agent 镜像。因此运行级验证采用：

- TypeScript build。
- control-plane 单元测试。
- runtime-agent Go 测试，确认未破坏现有 Go 侧。
- 如本地 Docker/K8s 可用，执行 `docker build` 和 `pnpm demo`；若不可用，在 summary 中记录原因。

## 成功标准

1. `SandboxStore` 可以列出当前记录。
2. GC 能按 TTL 删除过期 sandbox。
3. 删除失败会保留记录以便重试。
4. 创建失败的 sandbox 不会遗留不可 GC 的 Pod/Service。
5. `buildServer` 启动时自动启用 GC，关闭时停止 interval。
6. 新增测试脚本和测试用例通过。
7. README、plan 索引、summary、handover 均记录本阶段结果。
8. 阶段完成后 commit 并 push 当前分支。
