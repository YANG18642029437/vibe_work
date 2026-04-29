# 2026-04-29 配置集中管理执行计划（`.env`）

## 1. 目标

把项目配置统一到仓库根目录 `.env`，并保证 `.env` 不会进入 Git。

## 2. 执行步骤

1. **忽略规则**
   - 更新 `.gitignore`：忽略 `.env` 和 `.env.*`，保留 `.env.example`。

2. **配置模板**
   - 新增 `.env.example`，覆盖 control-plane、Java、runtime-agent、web、demo 需要的关键配置。
   - 在本地复制生成 `.env`。

3. **加载脚本**
   - 新增 `scripts/with-env.sh` 统一加载 `.env`。
   - 新增 `scripts/start-control-plane-java.sh` 启动 Java 服务。

4. **入口接入**
   - 更新根 `package.json` 脚本，使常用命令默认加载 `.env`。
   - 更新 `examples/demo.sh`，支持直接读取 `.env`。
   - 更新 `apps/web/vite.config.ts`，支持 `VITE_PROXY_TARGET`。

5. **文档和索引**
   - 更新 `README.md`、`docs/superpowers/plans/README.md`、`docs/summaries/README.md`、`docs/handover/*`。
   - 补齐本阶段总结文档。

6. **验证**
   - `git check-ignore -v .env`
   - `pnpm run start:control-plane --help`（或短时间启动）
   - `pnpm run build:web`
   - `pnpm run demo`（在服务可用前提下）

## 3. 风险与应对

1. **不同模块配置键冲突**
   - 应对：在 `.env.example` 以分组注释区分来源并保留现有键名。

2. **脚本仅通过根入口生效**
   - 应对：保留 `examples/demo.sh` 内部加载逻辑，并提供 Java 启动脚本。

3. **误提交真实密钥**
   - 应对：`.gitignore` 强制忽略 `.env`，只提交 `.env.example`。
