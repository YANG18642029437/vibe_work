---
name: vibe-work-git-governance
description: Use whenever code, docs, config, tests, or generated project files are modified in a workspace, including directories that are not yet git repositories.
---

# Git 提交规范

当你在 git workspace 中完成代码、文档、配置、测试或项目文件修改时，必须使用本 Skill。

## 硬性规则

1. 完成任务后，只要 workspace 中存在应提交的文件变更，必须创建 git commit。
2. 如果当前目录不是 git 仓库，必须先在当前 workspace 根目录执行 `git init` 创建仓库，再继续检查、暂存和提交。
3. 如果当前分支配置了远程仓库，并且凭证、网络和权限允许，commit 后必须 push 到远程仓库。
4. 不得提交运行态目录、密钥文件、依赖目录、构建产物、缓存文件或本地编辑器文件。
5. 不得使用 `git reset --hard`、`git checkout -- <file>` 等破坏性命令清理用户变更，除非用户明确要求。
6. 提交前必须检查 diff，确认只包含本次任务相关内容。
7. 如果存在用户已有的无关修改，不要回滚；只提交本次任务相关文件，无法区分时先说明风险。

## 强制触发场景

当系统或用户消息说明“本轮 AI 会话结束后的 workspace Git 状态”需要处理，或消息中显式引用 `$vibe-work-git-governance` 时，必须立即执行本 Skill 的标准流程。不要因为用户没有再次手动说“提交”而跳过，也不要只回复建议用户去版本控制页查看。

如果检查后没有应提交变更，必须说明 workspace 已干净或剩余变更为何不应提交。如果无法 commit 或 push，必须说明具体阻塞原因和下一步。

## 永远不要提交

至少排除以下内容：

- `.agent-state/`
- `.skills/`
- `.env`
- `.env.*`
- `*.local`
- `node_modules/`
- `.pnpm-store/`
- `.yarn/cache/`
- `.venv/`
- `venv/`
- `__pycache__/`
- `.pytest_cache/`
- `.mypy_cache/`
- `.ruff_cache/`
- `dist/`
- `build/`
- `coverage/`
- `.next/`
- `.nuxt/`
- `.turbo/`
- `.cache/`
- `*.log`
- `.DS_Store`
- `.idea/`
- `.vscode/`，除非项目明确要求提交 workspace 配置
- `*.pem`
- `*.key`
- `*.crt`
- `*.p12`
- `*.sqlite`
- `*.sqlite-*`

如果项目已有 `.gitignore`，优先尊重项目规则；如果发现上述文件未被忽略，应补充 `.gitignore`，但不要删除用户已有规则。

## 可以提交

以下文件根据任务需要可以提交：

- 源码、测试、文档、migration
- 配置模板，例如 `.env.example`
- lockfile，例如 `package-lock.json`、`pnpm-lock.yaml`、`yarn.lock`，前提是依赖确实发生变化
- 项目级配置，例如 `tsconfig.json`、`vite.config.ts`、`pom.xml`、`package.json`

## 标准流程

1. 确认仓库状态：`git rev-parse --is-inside-work-tree`
2. 如果不是 git 仓库，在当前 workspace 根目录执行：`git init`
3. 查看状态：`git status --short`
4. 检查忽略规则：`git status --ignored --short`
5. 查看本次相关 diff：`git diff` 和 `git diff --staged`
6. 如发现运行态、密钥、依赖或构建产物进入变更列表，先补充 `.gitignore` 或取消暂存。
7. 运行与本次修改匹配的验证命令。验证失败时先修复；无法修复时在最终说明中明确失败原因。
8. 只 stage 本次任务相关文件：`git add <files>`
9. 再次确认 staged diff：`git diff --staged`
10. 创建 commit，message 使用简洁动词开头。
11. 如果存在远程仓库，推送当前分支；当前分支没有 upstream 时使用 `git push -u origin <branch>`。
12. 最终回复必须说明 commit hash、是否 push 成功、未 push 的具体原因，以及验证命令和结果。

## 失败处理

- 创建 git 仓库失败：说明 `git init` 的失败原因，不要继续暂存或提交。
- 没有远程仓库：只做本地 commit，并说明没有 remote。
- push 失败：保留本地 commit，说明失败原因和下一步。
- 有未提交的无关用户变更：不要回滚；只提交可确认属于本次任务的文件。
- 发现密钥或敏感文件已被暂存：必须取消暂存并提醒用户。
