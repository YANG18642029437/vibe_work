# pi-agent 渐进式引入 pi-mono 内核 Implementation Plan

## Task 1: 配置与依赖准备

**Files**

- Modify: `apps/pi-agent/src/config.ts`
- Modify: `.env.example`
- Modify: `apps/pi-agent/package.json`

- [x] 增加 runtime engine 与 control-plane 调用配置。
- [x] 引入 `@mariozechner/pi-ai`、`@mariozechner/pi-agent-core`、`@mariozechner/pi-coding-agent` 依赖。

## Task 2: sandbox-aware tools 适配层

**Files**

- Create: `apps/pi-agent/src/tools/sandbox-control-plane-client.ts`
- Modify: `apps/pi-agent/src/core/tool-registry.ts`
- Modify: `apps/pi-agent/src/core/agent-session.ts`
- Modify: `apps/pi-agent/src/providers/openai-compatible-provider.ts`

- [x] 新增 control-plane task API client（read/write/bash/logs）。
- [x] ToolRegistry 增加工具定义与 API 映射提示。
- [x] planning 输入明确工具执行边界（不得误用宿主机执行）。

## Task 3: 测试与文档

**Files**

- Modify: `apps/pi-agent/src/planning.test.ts`
- Modify: `docs/domains/pi-agent-architecture.md`
- Modify: `docs/AI_CONTEXT.md`
- Modify: `docs/handover/2026-04-28-coze-mvp-active-context.md`
- Create: `docs/summaries/2026-04-29-pi-agent-pi-mono-incremental-kernel-summary.md`

- [x] 更新测试断言（工具列表新增 `logs`）。
- [x] 更新领域文档与 handover，沉淀“保留服务壳 + 替换内核”原则。
- [x] 补充阶段总结。

## Task 4: 回归与提交

- [x] 执行：
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build`
  - `bash ./scripts/with-env.sh pnpm run test:control-plane-java`
  - `bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test`
  - `git diff --check`
- [ ] `git commit` + `git push`
