---
name: vibe-work-workspace-preview
description: Use when a workspace project needs to be run, previewed, monitored, restarted, repaired, or given reusable run profiles, especially for repositories with multiple frontend, backend, docs, worker, or dependency services.
---

# 项目预览指导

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
9. Java、Go、Python 等多版本运行环境不得只写成说明字段；如果项目需要特定版本，先在当前环境中查找可用路径，找到后写入 Run Profile 的 `env`，例如 `JAVA_HOME`、`GOROOT`、`PYENV_VERSION` 或补充 `PATH`。找不到时不要伪造路径，最终输出“缺少运行环境”清单。

## 工作流

1. 读取项目入口文件：`README.md`、`package.json`、workspace 配置、框架配置、Docker/Compose、`.env.example`、构建文件。
2. 识别可运行目标：frontend、backend、docs、worker、database、custom。
3. 识别运行环境需求：从配置文件、构建脚本和 README 判断是否需要特定 Java、Go、Python、Node 或系统依赖；需要时优先在当前环境查找对应可执行文件或安装目录。
4. 生成 Run Profile：名称、类型、cwd、命令、env、端口、健康检查、依赖、监管策略。运行环境版本覆盖应落到 `env`，不要依赖不可执行的说明字段。
5. 向用户说明识别结果、已注入的环境变量、缺失运行环境和推荐主预览目标。
6. 用户确认后安装依赖、启动服务并执行健康检查。
7. 失败时读取日志，按权限修复代码或配置，再重新验证。
8. 验证完成后写回 Run Profile 和验证摘要。

## 初始化摘要

1. Profile 必须可被用户后续编辑；不要把枚举字段写成任意字符串习惯，`type`、`runMode`、端口 `protocol`、布尔策略和 `aiRepairPolicy` 必须使用 schema 允许值。
2. 不再生成独立 Java/Python/Go 运行环境展示字段，也不要预置空环境变量行或 `添加 JAVA_HOME`、`添加 GOROOT`、`添加 PYENV_VERSION` 等专用按钮；只有确实找到需要注入的变量时才写入 `env`。
3. `env` 用于真正影响进程启动的环境覆盖；命令中的 `JAVA_HOME=... mvn ...`、`PYENV_VERSION=... python ...` 应迁移到 `env`，命令本身保持可读。
4. `runMode=long_running` 用于需要常驻预览的服务；`manual` 用于一次性验证、构建、脚本或不应自动进入工作台启动的服务。
5. `autoRestart=true` 只表示进入工作台时确保 long-running profile 启动一次；不要理解为进程崩溃后的常驻后台守护。
6. `watchChanges=true` 只表示 AI run 完成后按本轮变更路径匹配 `watchScopes` 或默认 `cwd`，命中后提示验证；不要创建常驻文件 watcher，也不要因用户手动改文件自动触发。
7. `watchScopes` 应尽量指向该 profile 负责的项目目录，例如 `app/gomoku`；多项目仓库不要把所有 profile 都设置成仓库根目录。

## 运行环境查找

1. Java：先读取 `JAVA_HOME`，再查 `java -XshowSettings:properties -version`、`/usr/libexec/java_home -V`、常见 JDK 安装目录。需要固定 JDK 时写入 `env: [{ "name": "JAVA_HOME", "value": "...", "source": "ai_detected" }]`，必要时补 `PATH=$JAVA_HOME/bin:$PATH`。
2. Go：先读取 `GOROOT` 和 `go env GOROOT`，再查 `which go`。需要固定版本时写入 `GOROOT` 或补充对应 bin 目录到 `PATH`。
3. Python：先读取 `.python-version`、`pyproject.toml`、`runtime.txt`、`PYENV_VERSION`，再查 `python3 --version`、`pyenv versions`。需要固定 pyenv 版本时写入 `PYENV_VERSION`；需要虚拟环境时优先记录激活/创建命令，不写真实 secret。
4. Node：优先通过项目 lockfile 和 package manager 判断；如果需要固定 Node 版本，记录 `.nvmrc`、`.node-version` 或当前 `node --version` 证据。第一版不自动切换 nvm/asdf，除非当前环境已有明确命令且用户确认。
5. 未找到所需环境时，Run Profile 仍可保存，但最终必须列出缺少项、证据和建议安装方式。

## 运行监管

1. `installCommand` 应使用可观察、可超时、可重试的命令；长时间无输出时先报告网络、registry 或代理状态，不使用 `pkill` 清理。
2. `startCommand` 必须绑定固定端口和 `0.0.0.0`，并确认该端口未被控制台、agent-dialog、control-plane 或其他 profile 占用。
3. 长期运行的 `runMode=long_running` profile 只能通过预览设置页或 Run Profile API 启动、停止、重启；AI 不直接在 shell 里后台化进程。
4. 状态以 agent-dialog Run Profile 管理器为准：启动后先进入 `starting`，健康检查或端口检查通过后才是 `running`；停止由管理器按启动句柄、进程组和持久化 PID 清理。
5. 如果端口冲突，优先修改 Run Profile 的端口、健康检查和启动命令，再重新启动托管 profile。

## 需要时读取

- Run Profile 字段和示例：`references/run-profile-schema.md`
- 技术栈识别规则：`references/framework-detection.md`
