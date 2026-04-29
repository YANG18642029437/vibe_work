# Control Plane Sandbox TTL GC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 control-plane 增加基于 `ttlSeconds` 的 sandbox 自动清理能力。

**Architecture:** 在 control-plane 内新增 `gc.ts`，把过期判断、单轮清理和定时器封装为可测试单元；`SandboxStore` 提供列表能力；`buildServer` 创建并启动 GC，Fastify close 时停止。保持 MVP 内存态边界，不引入数据库、K8s controller 或任务队列。

**Tech Stack:** TypeScript、Fastify、Node `node:test`、tsx、pnpm、现有 K8s client。

---

### Task 1: 增加 control-plane 测试脚本和失败测试

**Files:**
- Modify: `apps/control-plane/package.json`
- Create: `apps/control-plane/src/gc.test.ts`

- [x] **Step 1: 增加测试脚本**

在 `apps/control-plane/package.json` 的 `scripts` 中增加：

```json
"test": "tsx --test src/**/*.test.ts"
```

- [x] **Step 2: 写失败测试**

创建 `apps/control-plane/src/gc.test.ts`，覆盖三个行为：

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { isSandboxExpired, runSandboxGarbageCollection } from "./gc.js";
import { SandboxStore } from "./sandbox-store.js";
import type { SandboxRecord } from "./types.js";

const makeRecord = (overrides: Partial<SandboxRecord> = {}): SandboxRecord => ({
  sandboxId: "sandbox-a",
  podName: "sandbox-a",
  serviceName: "sandbox-a",
  namespace: "vibe-work",
  image: "runtime:local",
  createdAt: "2026-04-28T00:00:00.000Z",
  ttlSeconds: 60,
  ...overrides
});

test("isSandboxExpired returns false before ttl deadline", () => {
  const record = makeRecord();
  assert.equal(isSandboxExpired(record, new Date("2026-04-28T00:00:59.000Z")), false);
});

test("isSandboxExpired returns true at ttl deadline", () => {
  const record = makeRecord();
  assert.equal(isSandboxExpired(record, new Date("2026-04-28T00:01:00.000Z")), true);
});

test("runSandboxGarbageCollection deletes only expired sandboxes", async () => {
  const store = new SandboxStore();
  const active = makeRecord({ sandboxId: "active", createdAt: "2026-04-28T00:01:00.000Z" });
  const expired = makeRecord({ sandboxId: "expired", createdAt: "2026-04-28T00:00:00.000Z" });
  const deleted: string[] = [];

  store.save(active);
  store.save(expired);

  const result = await runSandboxGarbageCollection({
    store,
    sandboxManager: {
      async deleteSandbox(record) {
        deleted.push(record.sandboxId);
      }
    },
    now: () => new Date("2026-04-28T00:01:01.000Z")
  });

  assert.deepEqual(deleted, ["expired"]);
  assert.equal(store.get("active"), active);
  assert.equal(store.get("expired"), undefined);
  assert.deepEqual(result, { scanned: 2, expired: 1, deleted: 1, failed: 0 });
});

test("runSandboxGarbageCollection keeps failed deletes for retry", async () => {
  const store = new SandboxStore();
  const expired = makeRecord({ sandboxId: "expired" });
  store.save(expired);

  const result = await runSandboxGarbageCollection({
    store,
    sandboxManager: {
      async deleteSandbox() {
        throw new Error("k8s unavailable");
      }
    },
    now: () => new Date("2026-04-28T00:02:00.000Z")
  });

  assert.equal(store.get("expired"), expired);
  assert.deepEqual(result, { scanned: 1, expired: 1, deleted: 0, failed: 1 });
});
```

- [x] **Step 3: 运行测试确认失败**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
FAIL because ./gc.js has no exported isSandboxExpired / runSandboxGarbageCollection yet
```

### Task 2: 实现可测试 GC 核心

**Files:**
- Modify: `apps/control-plane/src/sandbox-store.ts`
- Create: `apps/control-plane/src/gc.ts`

- [x] **Step 1: 为 SandboxStore 增加 list**

在 `SandboxStore` 中增加：

```ts
public list(): SandboxRecord[] {
  return Array.from(this.sandboxes.values());
}
```

- [x] **Step 2: 创建 gc.ts**

实现：

```ts
import type { SandboxRecord } from "./types.js";
import type { SandboxStore } from "./sandbox-store.js";

export interface SandboxDeleteManager {
  deleteSandbox(record: SandboxRecord): Promise<void>;
}

export interface SandboxGcResult {
  scanned: number;
  expired: number;
  deleted: number;
  failed: number;
}

export interface SandboxGcLogger {
  info(payload: unknown, message?: string): void;
  error(payload: unknown, message?: string): void;
}

export const isSandboxExpired = (record: SandboxRecord, now: Date): boolean => {
  const createdAtMs = Date.parse(record.createdAt);
  if (Number.isNaN(createdAtMs)) {
    return false;
  }
  return createdAtMs + record.ttlSeconds * 1000 <= now.getTime();
};

export const runSandboxGarbageCollection = async (options: {
  store: SandboxStore;
  sandboxManager: SandboxDeleteManager;
  now?: () => Date;
  logger?: SandboxGcLogger;
}): Promise<SandboxGcResult> => {
  const now = options.now?.() ?? new Date();
  const records = options.store.list();
  const result: SandboxGcResult = {
    scanned: records.length,
    expired: 0,
    deleted: 0,
    failed: 0
  };

  for (const record of records) {
    if (!isSandboxExpired(record, now)) {
      continue;
    }
    result.expired += 1;
    try {
      await options.sandboxManager.deleteSandbox(record);
      options.store.remove(record.sandboxId);
      result.deleted += 1;
    } catch (error) {
      result.failed += 1;
      options.logger?.error({ error, sandboxId: record.sandboxId }, "sandbox ttl gc delete failed");
    }
  }

  return result;
};
```

- [x] **Step 3: 跑测试确认通过**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
4 tests pass
```

### Task 3: 接入 Fastify 生命周期

**Files:**
- Modify: `apps/control-plane/src/config.ts`
- Modify: `apps/control-plane/src/gc.ts`
- Modify: `apps/control-plane/src/k8s.ts`
- Create: `apps/control-plane/src/k8s.test.ts`
- Modify: `apps/control-plane/src/server.ts`
- Modify: `apps/control-plane/tsconfig.json`

- [x] **Step 1: 增加配置**

在 `AppConfig` 增加：

```ts
sandboxGcIntervalMs: number;
```

在 `loadConfig` 增加：

```ts
sandboxGcIntervalMs: readNumber("SANDBOX_GC_INTERVAL_MS", 60_000)
```

- [x] **Step 2: 增加 SandboxGarbageCollector**

在 `gc.ts` 增加类：

```ts
export class SandboxGarbageCollector {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  public constructor(
    private readonly options: {
      intervalMs: number;
      store: SandboxStore;
      sandboxManager: SandboxDeleteManager;
      logger?: SandboxGcLogger;
    }
  ) {}

  public start(): void {
    if (this.options.intervalMs <= 0 || this.timer) {
      return;
    }
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.options.intervalMs);
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  public async runOnce(): Promise<SandboxGcResult | undefined> {
    if (this.running) {
      return undefined;
    }
    this.running = true;
    try {
      const result = await runSandboxGarbageCollection(this.options);
      if (result.expired > 0 || result.failed > 0) {
        this.options.logger?.info(result, "sandbox ttl gc completed");
      }
      return result;
    } finally {
      this.running = false;
    }
  }
}
```

- [x] **Step 3: 在 server.ts 接入**

在 `buildServer` 创建：

```ts
const sandboxGc = new SandboxGarbageCollector({
  intervalMs: config.sandboxGcIntervalMs,
  store: sandboxStore,
  sandboxManager,
  logger: server.log
});
```

注册生命周期：

```ts
server.addHook("onReady", async () => {
  sandboxGc.start();
});

server.addHook("onClose", async () => {
  sandboxGc.stop();
});
```

- [x] **Step 4: 运行测试和构建**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
```

Expected:

```text
test and build exit code 0
```

- [x] **Step 5: 修复 readiness 失败后的 orphan 清理**

新增 `apps/control-plane/src/k8s.test.ts`，先验证 `createSandbox` 在 readiness 失败时会调用 `deleteSandbox` 清理已创建资源；首次测试失败表现为 `deleted.length` 为 `0`。随后在 `K8sSandboxManager.createSandbox` 的 `waitRuntimeReady` 失败路径中执行 best-effort cleanup。

Run:

```bash
pnpm --filter @vibe-work/control-plane test
```

Expected:

```text
5 tests pass
```

### Task 4: 文档、验证和阶段提交

**Files:**
- Modify: `README.md`
- Modify: `apps/control-plane/README.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Modify: `docs/summaries/README.md`
- Create: `docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md`

- [x] **Step 1: 更新 README 与 summary 索引**

在 README 当前内容中登记 TTL GC 设计、plan 和 summary。  
在 `docs/summaries/README.md` 中登记 TTL GC summary。

- [x] **Step 2: 写 summary**

记录目标、完成内容、修改文件、测试命令、Docker/K8s 验证情况、已知限制、下一步。

- [x] **Step 3: 更新 handover**

记录本阶段完成项、验证命令和阶段 commit/push 规则执行状态。

- [x] **Step 4: 最终验证**

Run:

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

Expected:

```text
all commands exit code 0
```

- [x] **Step 5: 运行 Docker/K8s 级验证或记录不可用原因**

优先执行：

```bash
cd apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```

如当前已有可用 K8s 和 control-plane，再执行：

```bash
CONTROL_PLANE_URL=http://127.0.0.1:8337 RUNTIME_IMAGE=vibe-work-runtime-agent:local pnpm demo
```

如果不能执行，必须在 summary 中记录原因和恢复命令。

- [x] **Step 6: 提交并推送**

Run:

```bash
git status --short -uall
git add README.md apps/control-plane/README.md apps/control-plane/package.json apps/control-plane/src/config.ts apps/control-plane/src/gc.ts apps/control-plane/src/gc.test.ts apps/control-plane/src/k8s.ts apps/control-plane/src/k8s.test.ts apps/control-plane/src/sandbox-store.ts apps/control-plane/src/server.ts apps/control-plane/tsconfig.json docs/handover/2026-04-28-coze-mvp-active-context.md docs/summaries/2026-04-28-control-plane-ttl-gc-summary.md docs/summaries/README.md docs/superpowers/plans/2026-04-28-control-plane-ttl-gc.md docs/superpowers/plans/README.md docs/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md
git commit -m "feat: add sandbox ttl garbage collection"
git push origin codex/coze-mvp-foundation
```

Expected:

```text
commit and push succeed
```
