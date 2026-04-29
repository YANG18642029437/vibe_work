# pi-agent 渐进式引入 pi-mono 内核设计

日期：2026-04-29

## 背景

当前 `apps/pi-agent` 已作为稳定服务边界被 Java control-plane 调用：

- `GET /healthz`
- `POST /v1/planning/build`

项目已经围绕该边界打通前端、任务编排、对话事件与 sandbox 执行链路。直接整体替换为 `pi-mono` 脚手架会带来较高迁移风险。

## 设计原则

1. **保留服务壳**：保留 `apps/pi-agent` 的 HTTP API 形态，不打断 Java 调用边界。
2. **替换内核**：逐步引入 `pi-mono` 包（`pi-ai`、`pi-agent-core`、`pi-coding-agent`）替换内部 shim。
3. **sandbox-aware tools**：工具执行不得落在 pi-agent 宿主机，必须映射到 task sandbox API。

## 本阶段目标

1. 在 `apps/pi-agent` 内明确“工具只走 control-plane task API”的语义边界。
2. 引入 `sandbox-aware tools` 的客户端适配器（read/write/bash/logs 对应 task API）。
3. 引入 `pi-mono` 依赖包，为后续 provider/runtime 替换做准备，但不改变对外 API。

## 非目标

1. 本阶段不直接切换到完整 `pi-mono` runtime loop。
2. 不引入 Dashboard / Skills / Extensions 等重型能力。
3. 不改动 Java control-plane 调用协议。

## 方案

## 1) Tool Registry 明确 sandbox-aware 映射

`ToolRegistry` 从“纯字符串列表”升级为“工具定义 + 提示信息”：

- `read` -> `GET /tasks/{id}/files/read`
- `write` -> `POST /tasks/{id}/files/write`
- `bash` -> `POST /tasks/{id}/run-command`
- `logs` -> `GET /tasks/{id}/logs`

同时在 planning 输入里增加“工具执行边界”提示，约束模型不要把执行位置误判为 pi-agent 本机。

## 2) 新增 SandboxControlPlaneClient

新增 `src/tools/sandbox-control-plane-client.ts`，封装 task API 的 HTTP 调用：

- `readFile(path, taskId)`
- `writeFile(path, content, taskId)`
- `runCommand(command, taskId)`
- `readLogs(taskId, limit)`

当前阶段先作为可复用适配器，为后续 agent loop/tool calling 接入准备。

## 3) 配置项扩展

新增配置：

- `PI_AGENT_RUNTIME_ENGINE`（默认 `local-shim`）
- `PI_AGENT_CONTROL_PLANE_BASE_URL`
- `PI_AGENT_CONTROL_PLANE_TIMEOUT_MS`

用于下一阶段切换 runtime engine 并稳定调用 control-plane。

## 4) 引入 pi-mono 依赖

在 `apps/pi-agent/package.json` 添加：

- `@mariozechner/pi-ai`
- `@mariozechner/pi-agent-core`
- `@mariozechner/pi-coding-agent`

本阶段先完成依赖落地和边界收敛，下阶段再逐步替换 provider/runtime 实现。

## 验证

1. `pnpm --filter @vibe-work/pi-agent test`
2. `pnpm --filter @vibe-work/pi-agent build`
3. `pnpm run test:control-plane-java`
4. `pnpm --filter @vibe-work/web test`
5. `git diff --check`

## 验收标准

1. 现有 `/v1/planning/build` 行为兼容，不影响 Java 调用。
2. runtime metadata 中工具列表包含 `logs` 且保持稳定输出。
3. 工具定义与 planning 输入明确标识“control-plane task API 执行边界”。
4. `pi-mono` 依赖已进入工程，为下一阶段内核替换铺垫。
