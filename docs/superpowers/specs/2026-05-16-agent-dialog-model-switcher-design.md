# Agent Dialog 模型切换与展示设计

日期：2026-05-16  
状态：设计草案，待评审  
关联文档：
- `docs/superpowers/specs/2026-05-11-agent-dialog-cliproxy-gateway-design.md`
- `docs/superpowers/specs/2026-05-11-agent-dialog-provider-catalog-design.md`
- `docs/superpowers/specs/2026-05-10-agent-runtime-capability-awareness-design.md`
- `docs/protocols/provider-capability.md`
- `docs/protocols/session-runtime.md`

---

## 1. 背景

`agent-dialog` 已经支持 CLIProxy 网关模型目录、provider catalog、session `availableModels` 和 `PUT /v1/sessions/:sessionId/model`。当前 Web 也能在 composer 的 slash 菜单里切换模型。

新的问题是：网关里会有很多不同厂商和不同用途的模型，例如 `GPT`、`DeepSeek`、`Kimi`、`GLM`、`Doubao`、`MiniMax`。如果继续用一个简单字符串下拉，用户很难快速看清当前会话正在使用哪个模型，也很难在沉浸式工作台里自然切换。

本设计按 Coze Code 风格收敛：模型切换入口放在底部 composer 工具栏，使用紧凑按钮和弹出列表，不做大面积运行态面板。

## 2. 目标

1. Web 底部 composer 工具栏展示当前模型按钮，例如 `GLM 5.1`、`Kimi K2.6`。
2. 点击模型按钮弹出紧凑模型列表，选中项展示勾选状态。
3. 移除 `自动` 选项；session 始终有一个明确当前模型。
4. 默认模型由 `agent-dialog` 从 provider catalog / session defaults 计算，不要求用户手动选择。
5. 运行中允许切换模型，但只影响下一条消息，不中断当前 run。
6. 模型列表优先使用带 label 的结构化模型目录，兼容现有 `availableModels: string[]`。
7. 切换失败时保留原模型，并给出能定位网关路由问题的中文错误。

## 3. 非目标

1. 不做模型市场、收藏、最近使用、租户级模型治理。
2. 不做模型价格、上下文窗口、速度、推荐分等复杂展示。
3. 不引入 control-plane 代理模型目录；运行期模型事实仍由 sandbox 内 `agent-dialog` 负责。
4. 不支持跨 provider 切换，例如从 `codex` session 切到 `claude` provider。
5. 不改变 provider 调用协议；模型值仍作为 provider input 的 `model` 传入。

## 4. 用户体验设计

## 4.1 入口位置

模型入口放在对话 composer 底部工具栏，与附件、设置、技能、发送按钮同层：

```text
[+] [设置] [技能] [GLM 5.1 v]                         [麦克风] [发送]
```

原因：

1. 符合 Coze Code 风格，切换入口靠近输入行为。
2. 当前模型常驻可见，但不占用顶部工作台空间。
3. 和现有 `AgentDialogPanel` 结构贴合，改动集中在 composer 工具栏和模型 selector。

## 4.2 按钮展示

按钮只展示当前模型名：

1. 优先展示模型 `label`。
2. 没有 `label` 时展示模型 `id`。
3. 切换中展示 loading 状态，但保留旧模型名。
4. provider 不支持动态模型时禁用按钮，并用 tooltip 或 title 说明“当前 provider 不支持运行期切换模型”。

不展示 `自动`。如果 session 没有模型，`agent-dialog` 在创建或恢复时必须补齐默认模型。

## 4.3 弹出列表

第一版使用紧凑弹出列表：

1. 最大高度固定，超出后滚动。
2. 选中模型使用高亮背景和勾选图标。
3. 每个选项展示 `label || id`。
4. 可以在次级小字展示 `id`，仅当 `label` 与 `id` 不同时展示，方便排查网关配置。
5. 移动端或窄屏时弹层宽度不超过 composer 宽度。

第一版不做搜索。后续当模型数量超过 12 个时，再加搜索输入和分组。

## 5. 运行时行为

## 5.1 默认模型

session 创建时的默认模型选择规则保持与 provider catalog 一致：

1. 如果请求里传入 `runtimeDefaults.model`，优先使用该值。
2. 否则使用 provider catalog 的 `defaultModel`。
3. 否则使用当前 provider 可选模型列表第一项。
4. 如果仍没有模型，使用 `default` 作为兜底。

这保证 Web 首次进入工作台时总能展示一个明确模型。

## 5.2 切换模型

用户选择新模型后：

1. Web 调用 `PUT /v1/sessions/:sessionId/model`，body 为 `{ "model": "<modelId>" }`。
2. `agent-dialog` 更新 session runtime defaults。
3. `agent-dialog` 返回当前模型，并广播 `status` 事件。
4. Web 成功后更新本地 UI，并 toast `已切换模型：<label>`。
5. 下一条消息使用新的 defaults。

如果当前已有 run 在执行，切换不影响该 run。当前 run 的 provider input 已经在排队或启动时确定，切换只影响后续消息。

## 5.3 失败回退

如果切换失败：

1. Web 回退到切换前的模型。
2. toast 展示中文错误。
3. `unknown provider for model` 显示为“模型路由失败：<原始错误>”。
4. API key、token、gateway base URL 等敏感配置不出现在错误消息里。

## 6. 协议调整

## 6.1 保留现有字段

为兼容当前 Web reducer 和历史 transcript，继续保留：

```json
{
  "availableModels": ["gpt-5.5", "glm-5.1"]
}
```

## 6.2 新增结构化模型选项

在 session snapshot、`connected` payload 和 `status` payload 中新增可选字段：

```json
{
  "availableModelOptions": [
    {
      "id": "glm-5.1",
      "label": "GLM 5.1",
      "provider": "codex",
      "runnerMode": "codex_app_server"
    }
  ]
}
```

字段语义：

| 字段 | 含义 |
|---|---|
| `id` | provider 实际消费的模型 id，也是 `PUT /model` 提交值。 |
| `label` | Web 展示名。没有时使用 `id`。 |
| `provider` | 模型来源 provider，用于展示和排查。第一版不允许跨 session provider 切换。 |
| `runnerMode` | 模型对应 runner mode，用于过滤当前 session 可用模型。 |

Web 渲染优先级：

1. 有 `availableModelOptions` 时使用结构化列表。
2. 否则从 `availableModels` 生成 `{ id }`。
3. 如果两者都为空，使用当前模型生成单项，避免 selector 空白。

## 6.3 `PUT /model` 校验

`PUT /v1/sessions/:sessionId/model` 第一版校验：

1. `model` 必须是非空字符串。
2. 如果当前 session 有非空模型目录，`model` 必须在目录内。
3. 如果是历史 session 且模型目录为空，允许写入非空模型，避免恢复旧会话失败。

该校验只保护明显误选；模型是否能被网关真实路由，仍以 provider 调用结果为准。

## 7. 数据来源

模型目录来源顺序：

1. `VIBE_WORK_LLM_GATEWAY_MODELS_JSON` 解析出的 gateway models。
2. provider registry 的默认模型。
3. `default` 兜底。

`provider-catalog.ts` 继续负责按 `provider` 和 `runnerMode` 过滤模型。`SessionSupervisor.ensureSession` 在创建 session 时同时写入：

1. `availableModels`
2. `availableModelOptions`
3. `defaults.model`

恢复 session 时，如果历史状态只有 `availableModels`，可以按字符串列表补出 `availableModelOptions`。

## 8. Web 组件边界

建议新增或拆分：

1. `ModelSelectorButton`：底部 toolbar 中的模型按钮和弹层。
2. `model-options.ts`：把 session snapshot、runtime state、provider catalog 合并为可展示模型选项。
3. `AgentDialogPanel`：只负责把当前模型、选项和切换回调传给 selector。

现有 slash 菜单里的模型选择可以移除，或短期保留为同一个 selector 的入口。最终状态建议只保留底部按钮，避免两个入口状态不一致。

## 9. 事件与状态同步

Web 当前状态以以下顺序计算：

1. 本地正在切换的乐观值。
2. `runtimeState.model`。
3. `sessionView.runtimeDefaults.model`。
4. `modelFallback()`。

本轮保持这个思路，但把模型展示名从 `modelOptions` 中解析。`status.model` 到达后清理本地 override，避免长期覆盖真实状态。

SSE `status` 可带：

```json
{
  "model": "glm-5.1",
  "availableModels": ["glm-5.1", "kimi-k2.6"],
  "availableModelOptions": [
    { "id": "glm-5.1", "label": "GLM 5.1" },
    { "id": "kimi-k2.6", "label": "Kimi K2.6" }
  ]
}
```

## 10. 测试与验收

## 10.1 agent-dialog

1. provider catalog 能返回带 `label` 的模型目录。
2. session snapshot 同时返回 `availableModels` 和 `availableModelOptions`。
3. `PUT /model` 接受目录内模型并广播 `status.model`。
4. `PUT /model` 拒绝目录外模型。
5. 历史 session 只有 `availableModels` 时能恢复。

## 10.2 Web

1. composer 底部展示当前模型按钮。
2. 点击按钮弹出模型列表，无 `自动` 选项。
3. 选中模型有勾选状态。
4. 选择新模型调用 `PUT /model`，成功后按钮展示新 label。
5. 切换失败回退到旧模型并展示中文错误。
6. 运行中切换模型不会中断当前 run。
7. 模型列表很多时弹层滚动，不撑破 composer 或移动端宽度。

## 10.3 手工 smoke

1. 配置 gateway models：`GLM 5.1`、`Kimi K2.6`、`DeepSeek Chat`。
2. 启动 agent-dialog、control-plane、Web。
3. 进入 Codex 项目工作台，确认底部按钮展示默认模型。
4. 切换到 `Kimi K2.6`，发送下一条消息，确认 provider input 使用新模型。
5. 切换到网关未配置路由的模型，确认消息失败时提示“模型路由失败”。

## 11. 风险与取舍

1. **模型很多时找模型仍不够快**  
   第一版先用滚动列表。超过 12 个模型后再加搜索和分组，避免 MVP 过重。

2. **label 与 id 不一致导致排查困难**  
   弹层可在次级小字显示 id；错误消息仍返回 provider 的实际 id。

3. **运行中切换造成误解**  
   切换成功 toast 可补充“下一条消息生效”。当前 run 不改变模型。

4. **历史 session 字段不完整**  
   保留 `availableModels` 并从字符串列表补结构化选项，避免恢复旧会话失败。

## 12. 实施顺序

1. agent-dialog 扩展模型 option 类型和 session snapshot。
2. agent-dialog 为 `PUT /model` 增加目录内校验和测试。
3. Web 增加 `ModelSelectorButton`，接入底部 composer toolbar。
4. Web 移除或弱化 slash 菜单中的模型选择。
5. 补测试和 smoke 文档记录。

