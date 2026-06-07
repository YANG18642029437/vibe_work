# Development Gates

非轻量软件变更默认按阶段门推进，不要从想法直接写代码。

```text
OpenSpec -> gstack/autoplan -> Superpowers TDD -> gstack/review -> QA/gstack-browse -> gstack/ship -> OpenSpec archive
```

- OpenSpec 管需求、设计、规格、任务和归档。
- Superpowers 管 TDD、调试、计划执行和完成前验证。
- gstack 管计划审查、代码评审、QA、ship、deploy、canary。
- 有 OpenSpec 不等于通过 `gstack/autoplan`。
- 单元测试通过不等于通过 `gstack/review` 或 Browser Acceptance。
- `ship` 是唯一发布出口；commit、push、PR、deploy 不能在普通实现阶段顺手做。
- 没有阻塞时自动进入下一阶段；发布、部署、归档和破坏性操作仍需用户明确要求。
