# 用户最终验收治理规则补充总结

日期：2026-04-28

## 本轮目标

将用户的新要求固化为项目治理规则：主监督 Agent 自主制定计划并完成需求，用户只做最终校验；最终项目效果对齐 Coze Code/Coze Coding。

## 已完成内容

- 更新 heartbeat automation：`vibe-work-agent`。
- 明确主监督 Agent 每次唤醒后自主推进，不在中间过程等待用户确认。
- 明确所有需求仍必须保留设计文档、执行 plan、总结文档、测试记录、handover 记录、commit 和 push。
- 明确最终目标是达到 Coze Code/Coze Coding 风格效果。
- 明确 Coze 体验不清楚时，使用 Browser Use 打开 `https://code.coze.cn/home` 观察，再转化为 `vibe_work` 的最小可验证实现。

## 修改文件

- `AGENTS.md`
- `docs/superpowers/specs/2026-04-28-agent-supervision-governance-design.md`
- `docs/handover/2026-04-28-coze-mvp-active-context.md`
- `docs/summaries/README.md`
- `docs/summaries/2026-04-28-user-final-acceptance-governance-summary.md`

## 验证记录

本轮是治理规则和自动化 prompt 更新，不涉及代码逻辑变更。执行轻量验证：

```bash
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
git status --short -uall
```

## 下一步建议

主监督 Agent 继续自主选择下一个最小可验证阶段。优先方向：持久化 sandbox 映射、K8s 历史 sandbox 扫描清理、或 Coze 风格项目工作台体验拆解。

