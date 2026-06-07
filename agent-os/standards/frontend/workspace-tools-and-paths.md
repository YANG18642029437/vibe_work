# Workspace Tools And Paths

工作台工具入口由安装的 Skill 决定，不能只靠前端开关硬启。

```ts
preview -> vibe-work-workspace-preview
version-control -> vibe-work-git-governance
local-intranet -> vibe-work-local-intranet
```

- 默认可用工具：editor、terminal、integration-management、agent-dialog-settings。
- 需要 Skill 的工具必须检查 `AgentSkillSummary.installed`。
- Web 文件 mutation 后必须刷新文件树和 changed files。
- Web 禁止修改 `.agent-state` 和 `.skills`；这些目录由运行时维护。
- 删除非空目录、重命名目录、上传文件后，要同步关闭或更新已打开的文件 tab。
- AI run 完成后如果改动命中 run profile，应提示用户验证预览，而不是静默启动无限重跑。
