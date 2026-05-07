# Task 0 本地开发环境脚本 Handover

日期：2026-05-07
分支：`codex/redesign-implementation-plan-20260506`

## 当前进度

阶段 0 已完成：

- `.env.example`
- `scripts/with-env.sh`
- `scripts/dev/check-env.sh`
- README 本地环境检查说明

## 已验证命令

```bash
bash scripts/dev/check-env.sh
```

结果通过，最后输出 `ok`。

## 注意事项

- 当前本机 Java 是 17，后续 Java control-plane 目标为 JDK 21。
- 进入阶段 2 前建议确认 JDK 21 可用，例如通过 `JAVA_HOME` 或 SDK 管理工具切换。

## 下一步

等待用户验收阶段 0。

验收通过后，继续阶段 1：实现 `apps/agent-dialog` fake provider runtime。
