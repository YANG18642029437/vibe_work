# 2026-04-29 配置集中管理总结（`.env`）

## 1. 本阶段目标

按用户要求，将项目配置集中到根目录 `.env`，并保证 `.env` 不会提交到 Git。

## 2. 完成情况

1. 忽略规则已生效：
   - `.gitignore` 新增 `.env`、`.env.*`、`!.env.example`。
2. 新增配置模板：
   - `.env.example` 覆盖 control-plane、Java、runtime-agent、web、demo 全部关键变量。
3. 已创建本地 `.env`：
   - 由 `.env.example` 复制，用于本机运行（未入库）。
4. 新增统一加载脚本：
   - `scripts/with-env.sh`
   - `scripts/start-control-plane-java.sh`
5. 入口已对齐：
   - `package.json`：`dev/start/build control-plane`、`dev/build/test web`、`demo` 默认加载 `.env`。
   - `examples/demo.sh` 直接调用时也会读取 `.env`。
   - `apps/web/vite.config.ts` 新增 `VITE_PROXY_TARGET` 支持，移除硬编码代理地址。

## 3. 验证记录

1. `.env` 忽略验证：

```bash
git check-ignore -v .env
```

输出命中 `.gitignore` 对 `.env` 的忽略规则。

2. 环境变量加载验证：

```bash
bash ./scripts/with-env.sh bash -lc 'echo CONTROL_PLANE_PORT=$CONTROL_PLANE_PORT; echo AI_MODEL=$AI_MODEL; echo DB_HOST=$DB_HOST; echo VITE_PROXY_TARGET=$VITE_PROXY_TARGET'
```

输出正确回显 `.env` 中的变量值。

3. 前端构建验证：

```bash
pnpm run build:web
```

结果：构建成功（Vite build 通过）。

4. 自动化测试验证：

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/control-plane test
pnpm run test:web
```

结果：

1. `@vibe-work/control-plane`：`tests 48 / pass 48 / fail 0`
2. `@vibe-work/web`：`Test Files 2 passed`、`Tests 10 passed`

5. Node control-plane 启动验证：

```bash
pnpm run build:control-plane
pnpm run start:control-plane
curl -sS http://127.0.0.1:8337/healthz
```

结果：服务启动成功并返回 `{"status":"ok","service":"control-plane"}`。

6. Java control-plane 启动脚本验证：

```bash
bash ./scripts/start-control-plane-java.sh
curl -sS http://127.0.0.1:8337/healthz
```

结果：在 `.env` 设置 `JAVA_HOME` 后，JDK 21 启动成功，健康检查返回正常。

## 4. 结论

配置已完成统一收敛到根目录 `.env`，并通过脚本化方式贯通到主入口命令；`.env` 本地可用且不进入 Git，满足“抽离配置并禁止提交”的要求。
