# Workspace Preview Profile 编辑与运行态修复设计

日期：2026-05-19
状态：已实施
关联模块：`apps/web`、`apps/agent-dialog`

## 背景

预览设置页第一版已经具备 Run Profile 读取、保存、启动和停止的最小链路，但仍停留在“配置文件编辑器 + 进程句柄”的水平。用户实际使用时暴露出五类问题：不能新增 profile、已有 profile 保存失败不明显、枚举字段被做成普通输入框、`JAVA_HOME` 被迫写进命令、运行状态和停止动作不可靠。

## 目标

1. 允许用户在预览设置页新增自定义 Run Profile。
2. 让已有 profile 的保存失败可见，并避免枚举字段自由输入导致后端校验失败。
3. 将 `type`、`runMode`、`protocol`、布尔开关和 AI 修复策略改成选择控件或开关。
4. 移除独立“运行环境”区，统一通过环境变量编辑区指定 `JAVA_HOME`、`GOROOT`、`PATH` 等运行时覆盖。
5. agent-dialog 启动后先进入 `starting`，通过健康检查或端口检查确认后再进入 `running`。
6. 停止时先发 `SIGTERM`，等待退出，超时后升级 `SIGKILL`，并确保忽略 SIGTERM 的进程不会被误报为已停止。
7. agent-dialog 重启后，停止动作仍可根据持久化 runtime-state 中的 PID/process group 清理遗留进程。

## 非目标

1. 不实现 profile 模板市场。
2. 不实现完整依赖编排、服务发现或生产级进程守护。
3. 不让 Web 直接执行命令。
4. 不在 Run Profile 中保存真实 secret 明文。

## 设计

Web 侧继续保存完整 `RunProfileIndex`，新增 profile 时在当前 index 中插入一个默认 `custom` profile，并立即选中。表单按字段语义拆分为输入、选择、开关和只读展示。运行时版本和路径覆盖不再单独建 Java/Python/Go 字段，而是统一放到环境变量表；非 secret 变量会在 agent-dialog 启动进程时注入环境。

agent-dialog 侧保留 `RunProfileProcessManager` 为唯一进程入口。`start` 创建子进程后写入 `starting` 状态，并根据 `healthCheck` 执行 HTTP、TCP 或 command 检查；检查成功后写入 `running`，进程提前退出则写入 `failed`。`stop` 不再立即乐观标记 stopped，而是等待进程退出，超时后 `SIGKILL`，最后写入真实停止状态。若 agent-dialog 已重启导致内存进程表丢失，`stop` 会回退读取 `runtime-state.json` 中的 PID，并按 process group 终止遗留进程；读取 runtime-state 时也会把 PID 已不存在的 active 状态校准为 `stopped`。

## 验收

1. Web 测试覆盖新增自定义 profile、枚举选择和手动环境变量编辑。
2. agent-dialog 测试覆盖健康检查成功后进入 running。
3. agent-dialog 测试覆盖忽略 `SIGTERM` 的进程会被 `SIGKILL` 停止。
4. agent-dialog 测试覆盖 manager 内存句柄丢失后仍能停止持久化 PID 对应的进程组。
5. 运行相关 web 与 agent-dialog 测试、typecheck。
