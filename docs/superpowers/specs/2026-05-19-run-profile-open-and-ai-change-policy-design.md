# Run Profile 进入工作台与 AI 变更验证设计

日期：2026-05-19
状态：已确认，待实施
关联模块：`apps/web`、`apps/agent-dialog`

## 背景

预览设置页已经暴露 `自动重启` 和 `监听变更` 两个开关，但传统语义下的常驻进程守护和文件 watcher 对当前工作台太重，也容易产生后台误操作。用户确认保留现有字段名，但收窄语义：`自动重启` 只在进入工作台时确保长期运行 profile 启动一次；`监听变更` 只在 AI run 完成后基于本轮变更路径做一次 profile 匹配和验证提示。

## 目标

1. 保留 UI 字段名 `自动重启`、`监听变更`，不新增字段名。
2. `自动重启=true` 表示进入工作台时对 `long_running` profile 执行一次 ensure-start。
3. ensure-start 只在 profile 未真实运行时启动；已运行并健康的 profile 不因刷新页面被反复重启。
4. `监听变更=true` 表示 AI run 完成后检查本轮变更路径是否命中该 profile 的 `watchScopes`。
5. 命中后用 toast 提示用户验证相关 profile，MVP 不自动重启、不做共享依赖推断。

## 非目标

1. 不实现常驻文件 watcher。
2. 不实现进程异常退出后的后台自动拉起。
3. 不分析 import graph 或共享包影响范围。
4. 不在第一版自动重启所有命中的 profile。

## 设计

Web 侧在 Run Profile 列表加载完成且 session 就绪后，针对 `runMode=long_running` 且 `autoRestart=true` 的 profile 做一次进入工作台 ensure-start。判断依据来自 `runtimeState.profiles[profileId].status`：`running` 或 `starting` 视为已处理，其他状态调用现有 `startProfile`。用 sessionId + profileId 记录本页面已尝试过，避免 refetch 或 React 重渲染重复启动。

AI 变更验证在前端消费 agent-dialog SSE 状态。`file_changed` 事件在 reducer 中保留 `runId`，`turn.completed` 时记录 `lastCompletedRunId`。页面监听 `lastCompletedRunId` 变化后，取出同 runId 的 changed files，并用简单路径前缀匹配：

```text
scope = profile.watchScopes.length > 0 ? watchScopes : [profile.cwd]
match = changedPath === scope || changedPath startsWith scope + "/"
```

只有 `watchChanges=true` 的 profile 参与匹配。命中一个或多个 profile 时，通过 toast 告知“AI 修改了相关文件，建议验证这些预览”，并提供“验证”操作。MVP 的“验证”动作调用 `startProfile`，让已停止/失败的 profile 启动；已运行的 profile 由 start API 现有逻辑处理。

## 验收

1. 纯函数测试覆盖进入工作台自动启动候选过滤。
2. 纯函数测试覆盖 AI run 变更路径与 profile `watchScopes` / `cwd` 匹配。
3. reducer 测试覆盖 `file_changed` 保留 `runId`，`turn.completed` 写入 `lastCompletedRunId`。
4. Web 相关测试、typecheck 和 lint 通过。
