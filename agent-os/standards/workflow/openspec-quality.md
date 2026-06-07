# OpenSpec Quality

OpenSpec 是正式变更记录，不是临时备忘。

- 新功能、新协议、跨模块改造、用户可见行为变化，应优先创建 OpenSpec change。
- `proposal.md` 说明目标、范围、非目标和验收。
- `design.md` 说明架构、接口、风险和回滚。
- `tasks.md` 不要写成薄 checklist；应包含 Goal、Architecture、Tech Stack、File Structure、Tasks、Verification、门禁。
- delta `spec.md` 应使用中文说明，保留 OpenSpec 必需英文关键字。
- 已完成实现任务可以勾选；未执行的 `gstack/autoplan`、`gstack/review`、QA、`ship` 不能提前勾选。
- 实现中发现任务拆分不足，先更新 `tasks.md` 再继续。
