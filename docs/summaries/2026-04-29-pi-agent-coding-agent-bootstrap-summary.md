# pi-agent coding-agent bootstrap 重构完成总结

日期：2026-04-29

## 背景

用户要求 `apps/pi-agent` 使用 `https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent` 作为重构参考。当前 `pi-agent` 已能提供 planning，但内部边界仍偏向单一 planning service，需要向 coding-agent 的 session/resource/tool/event/host 结构收敛。

## 完成内容

1. 新增 coding-agent 风格核心模块：
   - `apps/pi-agent/src/core/coding-agent-host.ts`
   - `apps/pi-agent/src/core/event-bus.ts`
   - `apps/pi-agent/src/core/resource-loader.ts`
   - `apps/pi-agent/src/core/tool-registry.ts`
2. 新增 pi-style session manager：
   - `apps/pi-agent/src/sessions/session-manager.ts`
   - transcript 首行写入 `type=session/version/id/timestamp/cwd/key`
   - planning 写入 `message` 与 `custom/planning_result` entries，并保留 `id/parentId/timestamp`
3. `PlanningService` 已委托 `CodingAgentHost` 处理：
   - session 解析
   - `pi-resources/SYSTEM.md` 加载
   - tool registry 快照
   - runtime event 收集
   - planning session 落盘
4. `/v1/planning/build` 保持原字段兼容，并新增 `runtime` 元数据：
   - `sessionId`
   - `sessionKey`
   - `resources`
   - `tools`
   - `events`
5. 配置新增：
   - `PI_AGENT_DIR`
   - `PI_AGENT_RESOURCE_DIR`
   - `PI_AGENT_TRANSCRIPT_DIR` 继续兼容

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：全部通过（pi-agent test/build、control-plane-java test/build、web test/build、git diff --check）。

## 结论

`apps/pi-agent` 已从单一 planning/provider 结构推进到 headless coding-agent host 小闭环。它尚未直接引入完整 `@mariozechner/pi-coding-agent` runtime，但已经把 `pi-mono/packages/coding-agent` 中最关键的 session/resource/tool/event/host 边界固化到本项目可测试实现中。

## 提交记录

- commit：本阶段提交见当前分支最新提交记录
- 分支：`codex/coze-mvp-foundation`
