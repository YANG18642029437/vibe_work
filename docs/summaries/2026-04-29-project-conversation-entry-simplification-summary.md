# 项目对话入口收敛与实时刷新完成总结

日期：2026-04-29

## 背景

用户反馈项目对话区按钮暴露过多、执行过程刷新滞后，体验偏“调试台”。

## 完成内容

1. 主路径收敛：
   - 主界面只保留 `发送` 作为核心动作。
   - `计划确认执行`改为条件显示。
2. 调试能力收纳：
   - 新增 `高级调试` 折叠区，包含 `仅生成计划`、`执行命令`与命令输入框。
3. 实时刷新增强：
   - 在 `busy` 期间每 1s 轮询刷新对话事件，执行中可持续看到新事件。
4. 测试适配：
   - 更新 `App.test.tsx` 场景到新交互路径（主发送 -> 项目级 ai-chat）。

## 验证记录

```bash
pnpm --filter @vibe-work/web test -- App.test.tsx
pnpm --filter @vibe-work/web test
pnpm --filter @vibe-work/web build
git diff --check
```

结果：通过。

## 提交记录

- commit：`81d6527`（`feat: simplify conversation entry and add live refresh`）
- 分支：`codex/coze-mvp-foundation`
