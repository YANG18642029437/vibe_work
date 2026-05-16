---
name: workspace-preview
description: Use when a workspace project needs to be run, previewed, monitored, restarted, repaired, or given reusable run profiles, especially for repositories with multiple frontend, backend, docs, worker, or dependency services.
---

# Workspace Preview

## 使用场景

当用户需要运行、预览、重启、监管或修复当前 workspace 项目时使用本 Skill。复杂仓库中存在多个前端、后端、文档、worker 或依赖服务时必须使用。

## 硬性规则

1. 全部说明、推理摘要、默认提示词和引用文档使用中文；代码、命令、API 路径、配置键名、JSON 字段和专有名词可以保留英文。
2. 运行、验证、修复过程复用当前对话 session，步骤作为普通聊天消息逐条展示。
3. 必须生成或更新 `.agent-state/run-profiles/index.json`。
4. 不在仓库写入真实 secret；缺失 secret 时说明变量名、用途和补充方式。
5. 修改代码或配置前先说明原因，修改后汇总文件路径、修改目的和验证结果。
6. 高风险操作，例如 migration、删除数据、重置仓库、强制覆盖配置，必须先询问用户。
7. 禁止依赖 `ps`、`pkill`、`killall` 或按进程名猜 PID 来停止安装、构建或预览进程；启动、停止、重启长期预览必须交给 Run Profile 托管。
8. 本地 fake 模式下避免占用 Vibe Work 自身端口，尤其是 `5173`、`8080`、`8787`；前端预览优先选择空闲固定端口，例如 `4173`、`5174`、`3000`。

## 工作流

1. 读取项目入口文件：`README.md`、`package.json`、workspace 配置、框架配置、Docker/Compose、`.env.example`、构建文件。
2. 识别可运行目标：frontend、backend、docs、worker、database、custom。
3. 生成 Run Profile：名称、类型、cwd、运行环境、命令、env、端口、健康检查、依赖、监管策略。
4. 向用户说明识别结果和推荐主预览目标。
5. 用户确认后安装依赖、启动服务并执行健康检查。
6. 失败时读取日志，按权限修复代码或配置，再重新验证。
7. 验证完成后写回 Run Profile 和验证摘要。

## 运行监管

1. `installCommand` 应使用可观察、可超时、可重试的命令；长时间无输出时先报告网络、registry 或代理状态，不使用 `pkill` 清理。
2. `startCommand` 必须绑定固定端口和 `0.0.0.0`，并确认该端口未被控制台、agent-dialog、control-plane 或其他 profile 占用。
3. 长期运行的 `runMode=long_running` profile 只能通过预览设置页或 Run Profile API 启动、停止、重启；AI 不直接在 shell 里后台化进程。
4. 如果端口冲突，优先修改 Run Profile 的端口、健康检查和启动命令，再重新启动托管 profile。

## 需要时读取

- Run Profile 字段和示例：`references/run-profile-schema.md`
- 技术栈识别规则：`references/framework-detection.md`
