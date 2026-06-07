# Agent OS Usage

Agent OS 文档放在 `agent-os/`，标准放在 `agent-os/standards/`。

```text
agent-os/product/
agent-os/standards/
.claude/commands/agent-os/
```

- `plan-product` 维护产品使命、路线图和技术栈。
- `discover-standards` 从代码和文档提炼可注入标准。
- `index-standards` 保持 `agent-os/standards/index.yml` 与文件一致。
- `inject-standards` 在规划或实现前注入相关标准。
- `shape-spec` 用于规划较大功能；原命令要求 plan mode，Codex 中如果没有 AskUserQuestion，使用普通对话替代提问。
- 标准文件要短小、可扫描、面向 AI 执行，不写成长篇背景说明。
