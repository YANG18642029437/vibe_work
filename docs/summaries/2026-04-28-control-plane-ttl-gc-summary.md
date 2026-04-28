# Control Plane Sandbox TTL GC 完成总结

日期：2026-04-28

## 本轮目标

为 `control-plane` 增加基于 `ttlSeconds` 的后台自动 GC，避免调用方忘记删除 sandbox 时 Pod、Service 和内存记录长期残留。

## 已完成内容

- 新增 `SANDBOX_GC_INTERVAL_MS` 配置，默认 `60000`，小于等于 `0` 时禁用后台 GC。
- 新增 `SandboxStore.list()`，用于 GC 扫描当前内存 sandbox 记录。
- 新增 `apps/control-plane/src/gc.ts`：
  - `isSandboxExpired`
  - `runSandboxGarbageCollection`
  - `SandboxGarbageCollector`
- 在 `buildServer` 中接入 Fastify 生命周期：
  - `onReady` 启动 GC interval。
  - `onClose` 停止 GC interval。
- 新增 control-plane 测试脚本：
  - `pnpm --filter @vibe-work/control-plane test`
- 新增 GC 单元测试，覆盖：
  - TTL 未到期不删除。
  - TTL 到期删除。
  - 只删除过期 sandbox。
  - 删除失败时保留记录等待重试。
- 修复创建阶段的 orphan 风险：Pod/Service 已创建但 runtime-agent readiness 失败时，`createSandbox` 会 best-effort 调用 `deleteSandbox` 清理资源。
- 完成 Docker 镜像构建、端到端 demo 和 TTL GC K8s smoke test。

## 修改文件

- `apps/control-plane/package.json`
- `apps/control-plane/README.md`
- `apps/control-plane/src/config.ts`
- `apps/control-plane/src/gc.ts`
- `apps/control-plane/src/gc.test.ts`
- `apps/control-plane/src/k8s.ts`
- `apps/control-plane/src/k8s.test.ts`
- `apps/control-plane/src/sandbox-store.ts`
- `apps/control-plane/src/server.ts`
- `apps/control-plane/tsconfig.json`
- `README.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`
- `docs/summaries/README.md`
- `docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
- `docs/superpowers/plans/README.md`
- `docs/superpowers/plans/2026-04-28-control-plane-ttl-gc.md`
- `docs/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md`

## TDD 记录

先新增 `apps/control-plane/src/gc.test.ts` 和 test 脚本，运行：

```bash
pnpm --filter @vibe-work/control-plane test
```

首次结果：

```text
exit code 1
ERR_MODULE_NOT_FOUND: Cannot find module .../src/gc.js
```

随后实现 `gc.ts` 和 `SandboxStore.list()`，再次运行测试通过。

子智能体复核指出：如果 K8s Pod/Service 创建成功但 runtime-agent readiness 失败，资源不会进入 `SandboxStore`，TTL GC 无法扫描，可能产生 orphan。为此新增 `apps/control-plane/src/k8s.test.ts`：

```bash
pnpm --filter @vibe-work/control-plane test
```

首次结果：

```text
exit code 1
createSandbox cleans up created resources when readiness fails
AssertionError: 0 !== 1
```

实现 `createSandbox` readiness 失败路径的 best-effort cleanup 后，再次运行测试通过。

## 验证记录

### control-plane 单元测试

```bash
pnpm --filter @vibe-work/control-plane test
```

结果：

```text
exit code 0
tests 5
pass 5
fail 0
```

### control-plane 构建

```bash
pnpm --filter @vibe-work/control-plane build
```

结果：

```text
exit code 0
tsc -p tsconfig.json 执行成功
```

### runtime-agent Go 测试

```bash
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

```text
exit code 0
ok vibe.work/runtime-agent (cached)
```

### Docker 镜像构建

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

结果：

```text
exit code 0
naming to docker.io/library/vibe-work-runtime-agent:local done
```

### 端到端 demo

启动 control-plane：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=1000 pnpm --filter @vibe-work/control-plane start
```

执行 demo：

```bash
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

结果：

```text
exit code 0
create sandbox -> write file -> exec -> logs -> delete sandbox 全链路通过
```

### TTL GC K8s smoke test

启动 control-plane：

```bash
CONTROL_PLANE_PORT=8337 SANDBOX_GC_INTERVAL_MS=1000 pnpm --filter @vibe-work/control-plane start
```

创建 1 秒 TTL sandbox 并等待：

```bash
curl -sS -X POST http://127.0.0.1:8337/sandboxes \
  -H 'content-type: application/json' \
  -d '{"image":"vibe-work-runtime-agent:local","ttlSeconds":1}'
```

验证结果：

```text
GET /sandboxes/1bf6f1d7
HTTP_STATUS=404
{"error":{"code":"SANDBOX_NOT_FOUND","message":"sandbox 1bf6f1d7 does not exist"}}
```

control-plane 日志：

```text
scanned=1 expired=1 deleted=1 failed=0 msg="sandbox ttl gc completed"
```

## 已知限制

- GC 只扫描当前 control-plane 内存中的 sandbox 记录；control-plane 重启前创建但内存已丢失的 sandbox 不会被本阶段 GC 发现。
- GC 删除失败时只记录日志并等待下一轮重试，没有持久失败队列。
- 本阶段没有新增外部 API，GC 状态只能通过日志观察。

## 下一步建议

下一阶段可以补充持久化 sandbox 映射，或增加 control-plane 对 namespace 中历史 sandbox 的 label/annotation 扫描，以解决重启后遗留 sandbox 的清理问题。
