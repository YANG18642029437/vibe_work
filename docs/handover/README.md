# handover 文档

用于在任务中断时，让新会话快速接手。

## 当前活跃文档

- `2026-04-28-coze-mvp-active-context.md`：当前分支、已完成项、待办项、运行命令、风险点。

## 关联机制

- 主监督 Agent heartbeat automation：`vibe-work-agent`，每 5 分钟唤醒当前线程检查项目状态、推进未完成目标并维护文档/测试记录。
- 执行计划入口：`../superpowers/plans/README.md`。
- 完成总结入口：`../summaries/README.md`。
