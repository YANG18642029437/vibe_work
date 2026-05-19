# 项目预览指导协议

本文记录 `vibe-work-workspace-preview` Skill、Run Profile 配置、agent-dialog browser API 和 Web 入口规则。当前事实以源码类型、路由和测试为准。

## Skill 依赖

新标签页只有在当前 session 已安装 `vibe-work-workspace-preview` Skill 时展示 `预览` 入口。未安装、Skill 列表加载中或 Skill Center 读取失败时，Web 不展示该入口。

`vibe-work-workspace-preview` 的职责是指导 AI 分析、运行、监管、重启、诊断和修复 workspace 项目。运行和修复过程复用当前对话 session，不创建额外后台 AI session。

Web 工具入口统一通过 `workspace-tool-availability` 按 Skill 安装状态 gating；后续类似版本控制、预览、部署等工具都应在同一映射中声明依赖的官方 Skill。

所有预览自动行为也必须受同一 Skill gating 约束：未安装 `vibe-work-workspace-preview` 时，不自动启动 `autoRestart` profile，不在 AI run 完成后触发 `watchChanges` 验证提示，也不发送预览分析或诊断指令。

## Run Profile 文件

```text
.agent-state/run-profiles/index.json
.agent-state/run-profiles/runtime-state.json
```

`index.json` 是用户和 AI 共同维护的可编辑配置事实，包含多个 profile。`runtime-state.json` 是 agent-dialog 写入的运行事实，包含状态、PID、预览 URL 和最近日志。

## agent-dialog API

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/v1/sessions/{sessionId}/run-profiles` | 读取 Run Profile index 和 runtime state。 |
| `PUT` | `/v1/sessions/{sessionId}/run-profiles` | 保存完整 Run Profile index。 |
| `POST` | `/v1/sessions/{sessionId}/run-profiles/{profileId}/start` | 按 profile 启动命令并记录状态。 |
| `POST` | `/v1/sessions/{sessionId}/run-profiles/{profileId}/stop` | 停止 profile 运行进程。 |

Web 不直接执行命令，只调用 agent-dialog API 或向当前 AI 对话发送 `vibe-work-workspace-preview` 指令。

## Web 规则

1. `WorkspaceToolHub` 只在已安装 `vibe-work-workspace-preview` 时展示 `预览`。
2. 点击 `预览` 打开 `预览设置` tab，而不是静默启动项目。
3. 预览设置页左侧展示 Run Profiles，中间编辑当前 profile，右侧展示状态、预览 URL、日志和诊断入口。
4. `AI 分析` 和 `让 AI 诊断` 都通过当前 session 的 `/messages` 发送普通用户消息，方便用户观察 AI 处理步骤。
5. 进入工作台的 `autoRestart` 和 AI 完成后的 `watchChanges` 只在 `vibe-work-workspace-preview` 已安装时生效。

## 安全规则

1. 真实 secret 不写入仓库或 Run Profile 明文字段。
2. 高风险命令需要 AI 在当前对话中说明风险并等待用户确认。
3. `cwd` 必须限制在 workspace 内。
4. AI 修改代码或配置必须进入 Git 可见变更，并在最终摘要说明。
