# 2026-04-29 配置集中管理设计（`.env`）

## 1. 背景

当前项目存在多语言与多入口（TypeScript control-plane、Java control-plane、Go runtime-agent、web、demo 脚本），配置来源分散，导致：

1. 启动命令需要重复拼接环境变量。
2. 不同模块默认值不一致时不易发现。
3. API key / 密码类配置缺乏统一承载位置。

用户要求将配置抽离到一个 `.env` 文件，并确保不提交到 Git。

## 2. 目标

1. 在仓库根目录提供统一 `.env` 配置入口。
2. `.env` 文件不进入 Git 历史。
3. 提供可提交的模板文件（`.env.example`）用于协作和新环境初始化。
4. 常用启动入口默认加载 `.env`，减少手工导出环境变量。

## 3. 方案

## 3.1 文件规范

1. 新增 `.env.example`：记录全部可配置项和默认示例值。
2. 根目录创建本地 `.env`（由 `.env.example` 复制），仅本机使用。
3. `.gitignore` 新增：
   - `.env`
   - `.env.*`
   - `!.env.example`

## 3.2 统一加载入口

1. 新增 `scripts/with-env.sh`：
   - 优先读取 `${ENV_FILE}`，默认 `${ROOT_DIR}/.env`。
   - `source` 后 `exec` 目标命令。
2. 新增 `scripts/start-control-plane-java.sh`：
   - 通过 `with-env.sh` 启动 Java fat jar。

## 3.3 现有入口对齐

1. 根 `package.json` 脚本改为通过 `with-env.sh` 启动：
   - `dev:control-plane`
   - `build:control-plane`
   - `start:control-plane`
   - `dev:web`
   - `demo`
2. `examples/demo.sh` 增加独立 `.env` 读取（避免被直接调用时丢失配置）。
3. `apps/web/vite.config.ts` 支持 `VITE_PROXY_TARGET`，避免代理地址硬编码。

## 4. 配置范围

`.env.example` 收敛以下变量：

1. control-plane 公共变量（port/namespace/runtime image/timeout 等）。
2. Java 数据源与 Redis（`DB_*`、`REDIS_*`）。
3. AI provider（`AI_*`）。
4. runtime-agent（`WORKSPACE_ROOT`、输出大小、日志上限等）。
5. web（`VITE_CONTROL_PLANE_BASE_URL`、`VITE_PROXY_TARGET`）。
6. demo（`CONTROL_PLANE_URL`、`RUNTIME_IMAGE`）。

## 5. 安全约束

1. `.env` 禁止提交到 Git。
2. `.env.example` 只允许示例值与占位值，不含真实密钥。
3. 所有密钥继续通过环境变量注入，不写入源码或 `application.yml` 默认值。

## 6. 验证策略

1. 检查 `.env` 已被 git ignore。
2. 验证 `pnpm run start:control-plane`、`pnpm run dev:web`、`pnpm run demo` 可加载 `.env`。
3. 验证 Java 启动脚本可通过 `.env` 启动（jar 存在时）。
