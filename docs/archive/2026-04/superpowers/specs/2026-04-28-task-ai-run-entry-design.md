# Task AI 自然语言执行入口设计

日期：2026-04-28

## 背景

当前工作台已支持“手写命令 -> `POST /tasks/:id/run-command` 执行”，但用户要达到 Coze Code 风格体验，仍缺少最小可用的 AI 入口：用户输入自然语言后，系统能先生成执行方案，再自动落到 sandbox 执行，而不是要求用户自己写 shell。

上一阶段已经完成部署审计快照，可追溯 commit/plan/summary。本阶段优先补“自然语言任务入口”的可用闭环，形成：

自然语言描述 -> AI 规划 -> 自动命令执行 -> task 状态回写 -> 文件/日志刷新。

## 目标

1. 在 control-plane 新增 task 级 AI 执行入口：`POST /tasks/:id/ai-run`。
2. AI 执行入口返回规划信息（策略、步骤、生成命令），并复用现有 run-command 执行链路。
3. 在 web 工作台增加“AI 执行”入口和规划展示，用户可直接用自然语言触发任务执行。
4. 通过单元测试、构建测试、前端可用性验证和 Docker/K8s smoke 证明闭环可用。

## 非目标

- 不接入真实外部大模型 API。
- 不实现多轮对话记忆、流式 token、工具编排 DAG。
- 不引入数据库持久化 planning history。
- 不替代已有手写命令入口，二者并存。

## 方案选择

### 方案 A：rule-based planner（本阶段采用）

使用本地规则把自然语言映射到最小可执行命令模板（HTML 脚手架、TypeScript 脚手架、README 占位），返回 planning 元数据并立即执行。

优点：无外部依赖、可测试、可 smoke。  
缺点：智能度有限，策略覆盖面小。

### 方案 B：接入真实 LLM

优点：更接近真实 AI。  
缺点：需要密钥、网络和安全治理，不适合当前 MVP 阶段。

### 方案 C：仅返回规划不执行

优点：风险低。  
缺点：无法形成“自然语言 -> 执行结果”闭环，不满足当前阶段目标。

## API 设计

### POST /tasks/:id/ai-run

请求体（最小）：

```json
{
  "prompt": "生成一个带标题的 index.html",
  "image": "vibe-work-runtime-agent:local",
  "ttlSeconds": 120,
  "timeoutMs": 5000
}
```

字段说明：

- `prompt` 可选；不传时使用 task 的 `prompt`。
- 其余执行参数与 `run-command` 保持一致。

响应体：

```json
{
  "task": { "...": "TaskRecord" },
  "sandbox": {
    "sandboxId": "sandbox_x",
    "created": true
  },
  "planning": {
    "mode": "rule-based",
    "prompt": "生成一个带标题的 index.html",
    "strategy": "html_scaffold",
    "steps": [
      "分析自然语言目标",
      "选择 html 脚手架策略",
      "生成可执行命令"
    ],
    "command": "printf '<!doctype html>...' > index.html"
  },
  "execution": {
    "command": "printf '<!doctype html>...' > index.html",
    "exitCode": 0,
    "stdout": "",
    "stderr": "",
    "durationMs": 8,
    "truncated": false
  }
}
```

错误处理：

- task 不存在：`TASK_NOT_FOUND`（404）
- prompt 缺失（请求和 task 都无有效 prompt）：`INVALID_REQUEST`（400）
- sandbox / runtime 错误沿用现有 run-command 行为

## planner 规则（MVP）

输入 `prompt`（转小写）后按关键字匹配：

1. 命中 `html` / `网页` / `页面` / `preview` / `landing`  
   - strategy: `html_scaffold`
   - command: 生成 `index.html`
2. 命中 `ts` / `typescript` / `node` / `脚本`  
   - strategy: `ts_scaffold`
   - command: 生成 `src/main.ts`
3. 其余  
   - strategy: `readme_seed`
   - command: 生成 `README.md`

所有命令模板为固定文本，避免把原始 prompt 直接拼进 shell，降低注入风险。

## 前端设计

1. 在“执行”面板新增：
   - `AI 输入` 文本域（默认使用当前 task.prompt，可编辑）。
   - `AI 执行` 按钮。
2. 触发后调用 `POST /tasks/:id/ai-run`。
3. 页面展示 `planning`：
   - `strategy`
   - `steps`
   - `command`
4. 执行成功后沿用现有路径刷新：
   - task 状态
   - logs
   - workspace 文件

## 验证要求

1. 先写失败测试，再实现（TDD）。
2. 后端测试覆盖：
   - `POST /tasks/:id/ai-run` 返回 planning + execution；
   - 可根据 prompt 选择不同策略；
   - task 不存在和 prompt 缺失错误。
3. 前端测试覆盖：
   - API client 的 `runTaskWithAi`；
   - 页面点击 “AI 执行” 后展示 planning 信息并刷新文件/日志。
4. 全量验证：
   - `git diff --check`
   - `pnpm --filter @vibe-work/control-plane test`
   - `pnpm --filter @vibe-work/control-plane build`
   - `pnpm --filter @vibe-work/web test`
   - `pnpm --filter @vibe-work/web build`
   - `cd apps/runtime-agent && PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`
5. Docker/K8s smoke：
   - project/task -> `POST /tasks/:id/ai-run` -> `GET /tasks/:id/files/read` 验证产物 -> delete sandbox。

## 成功标准

1. 用户在前端输入自然语言即可触发 task 执行，无需手写命令。
2. API 返回可展示的 planning 元数据，前端可见策略和生成命令。
3. 测试、构建、smoke 全部通过。
4. 设计/计划/总结/handover/README 索引留痕完成，阶段 commit 并 push。
