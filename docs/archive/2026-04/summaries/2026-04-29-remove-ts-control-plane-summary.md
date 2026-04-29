# 移除 TypeScript Control-Plane 完成总结

日期：2026-04-29
分支：`codex/coze-mvp-foundation`

## 目标

按用户要求移除历史 `apps/control-plane`（TypeScript/Node），统一后端主链路为 Java `apps/control-plane-java`。

## 完成内容

1. 删除目录：
   - `apps/control-plane/**`（全部移除）

2. 根脚本切换为 Java-only：
   - 保留并使用：
     - `test:control-plane-java`
     - `build:control-plane-java`
     - `start:control-plane-java`
   - 移除 TypeScript control-plane 相关脚本入口。

3. 工程元数据更新：
   - `pnpm install --lockfile-only` 刷新锁文件，移除 `apps/control-plane` importer 相关记录。

4. 文档同步：
   - `AGENTS.md`、`README.md` 与执行计划中明确 Java 为唯一主后端。

## 验证记录

```bash
git status --short
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

结果：

1. `git status` 中 `apps/control-plane/**` 为删除状态，符合预期。
2. Java 测试通过。
3. Java 构建通过。

## 影响说明

1. 后续所有 control-plane 功能迭代与验收都以 Java 模块为准。
2. 历史 TS control-plane 相关命令和路径仅作为历史记录，不再作为当前可执行路径。
