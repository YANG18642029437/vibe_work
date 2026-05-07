# Task 0 本地开发环境脚本总结

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 完成内容

- 新增 `.env.example`，登记第一版本地开发默认配置。
- 新增 `scripts/with-env.sh`，用于在执行命令前加载仓库根目录 `.env`。
- 新增 `scripts/dev/check-env.sh`，用于检查本地基础工具链。
- 更新 `README.md`，记录本地环境检查命令。

## 验证记录

执行命令：

```bash
chmod +x scripts/with-env.sh scripts/dev/check-env.sh
bash scripts/dev/check-env.sh
```

实际输出：

```text
java: openjdk version "17.0.18" 2026-01-20 LTS
mvn: Apache Maven 3.9.14 (996c630dbc656c76214ce58821dcc58be960875b)
node: v24.14.1
pnpm: 10.33.0
docker: Docker version 29.4.0, build 9d7ad9f
ok
```

## 风险与备注

- 阶段 0 只检查工具是否可用，因此本阶段通过。
- 后续 `apps/control-plane` 目标是 JDK 21；当前本机 `java` 为 17。进入 Java control-plane 实现阶段前，需要切换到 JDK 21 或在 summary 中记录替代验证方式。

## 用户验收方式

```bash
bash scripts/dev/check-env.sh
```

看到最后一行 `ok` 即表示阶段 0 环境检查脚本可用。
