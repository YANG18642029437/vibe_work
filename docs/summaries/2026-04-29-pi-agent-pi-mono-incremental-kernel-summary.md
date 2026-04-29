# pi-agent 渐进式引入 pi-mono 内核总结

日期：2026-04-29

## 结论

本阶段按“保留 `apps/pi-agent` 服务壳 + 渐进替换内部 runtime”的路线完成第一步落地：  
对外 API 不变，内部先收敛 sandbox-aware 工具边界并引入 pi-mono 依赖。

## 已完成

1. 配置与依赖
   - 新增 `PI_AGENT_RUNTIME_ENGINE`（默认 `local-shim`）。
   - 新增 `PI_AGENT_CONTROL_PLANE_BASE_URL`、`PI_AGENT_CONTROL_PLANE_TIMEOUT_MS`。
   - 引入依赖：`@mariozechner/pi-ai`、`@mariozechner/pi-agent-core`、`@mariozechner/pi-coding-agent`。
2. 工具边界收敛
   - 新增 `SandboxControlPlaneClient`，封装：
     - `GET /tasks/{id}/files/read`
     - `POST /tasks/{id}/files/write`
     - `POST /tasks/{id}/run-command`
     - `GET /tasks/{id}/logs`
   - `ToolRegistry` 升级为“工具定义 + API 映射提示”，并在 runtime tools 中加入 `logs`。
3. Planning 输入增强
   - 在 planning input 明确提示“所有读写与命令执行必须面向 task sandbox API，不可假设宿主机执行”。
   - OpenAI-compatible provider 系统提示同步增加该约束。
4. 文档同步
   - 设计、计划、handover、domain、AI_CONTEXT 均已更新，记录本阶段策略与边界。

## 验证

已执行：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
git diff --check
```

结果：

- `pi-agent`：测试通过（6/6），构建通过。
- `control-plane-java`：测试通过（11/11）。
- `web`：测试通过（14/14）。
- `git diff --check`：通过。

## 下一步

1. 在不改 API 的前提下，把 provider 实现从手写 fetch 逐步替换为 `pi-ai` 抽象。
2. 将 `AgentSessionRuntime` 从本地 shim 逐步切换到 `pi-coding-agent` SDK runtime（通过 `PI_AGENT_RUNTIME_ENGINE` 控制）。
3. 将 `SandboxControlPlaneClient` 真正接入 tool calling loop（而不仅是当前的 planning 边界描述）。
