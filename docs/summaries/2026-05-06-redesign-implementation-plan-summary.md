# 重新设计实现方案总结

日期：2026-05-06
分支：`codex/redesign-implementation-plan-20260506`

## 本次完成

- 已从最新 `main` 创建新分支。
- 已确认 `main` 当前只有 README、AGENTS、Coze 调研和初版 K8s runtime-agent 设计，没有应用代码。
- 已对照旧分支 `codex/open-sandbox-replacement` 的变更范围，确认旧路线一次性引入能力过多，不作为新主线直接合并。
- 已重新设计推荐路线：Java control-plane + Go runtime-agent + K8s Pod + React 工作台 + 独立 pi-agent planning boundary。
- 已新增设计文档、实施计划、AI 快速上下文、长期主题索引和 handover。
- 已补充 `.gitignore`，避免 `.env`、构建产物和临时进程文件误入提交。

## 关键结论

推荐从 K8s 原生 sandbox MVP 重新推进，但第一阶段必须有用户可见工作台，不只做 API demo。OpenSandbox、agent-bridge、Codex/Claude 长连接和去 task 架构作为后续增强阶段，不进入第一条实现主线。

## 验证记录

本次只修改文档和忽略规则，没有改动 sandbox 执行链路代码，因此未执行 Docker 或 K8s 级验证。

已执行：

```bash
git diff --check
git status --short --branch --untracked-files=all
```

结果：

- `git diff --check` 通过。
- `git status --short --branch --untracked-files=all` 确认本次只需要提交 `.gitignore`、`README.md` 和新增文档；旧分支遗留的 `apps/pi-agent/.pi-bot/...jsonl` 保持未跟踪。

## 后续建议

下一阶段按 `docs/superpowers/plans/2026-05-06-k8s-product-mvp-redesign.md` 从 Task 1 开始执行。由于当前工作区仍有旧分支遗留的未跟踪源码，后续提交必须使用精确 `git add`，不要批量添加 `apps/`。
