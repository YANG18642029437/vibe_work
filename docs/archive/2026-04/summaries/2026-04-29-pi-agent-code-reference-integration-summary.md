# pi-agent 结构化 code_reference 集成完成总结

日期：2026-04-29

## 背景

此前 `code_reference` 主要由 Java 从 command 文本推断。该方式缺少 `pi-agent` 语义输出，不利于后续按 Agent 上下文精准展示引用文件。

## 完成内容

1. `apps/pi-agent`：
   - `PlanningBuildResponse` 新增 `codeReferences` 字段。
   - rule-based/mock 规划输出结构化引用。
   - `ensurePlanningResponse` 新增引用归一化与兜底推断（当 provider 未返回时，从 command 推断）。
   - OpenAI compatible provider 增加 `codeReferences` 提示词与解析逻辑。
2. `apps/control-plane-java`：
   - `AiPlanning` 新增 `codeReferences`，并保留旧构造兼容。
   - `PiAgentPlanningClient` 解析 `codeReferences`。
   - `ProjectTaskController` 规划事件写入改为遍历结构化引用生成 `code_reference`。
3. 测试覆盖：
   - `pi-agent` 测试断言 `codeReferences` 存在。
   - `AiPlanningSupportTest` 断言 `codeReferences` 解析结果。
   - `ProjectTaskControllerTest` 新增 structured reference 事件断言。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/pi-agent build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
git diff --check
```

结果：

- `pi-agent test`：4 tests passed（首次在沙箱内因 `tsx` IPC socket 权限失败，提权后通过）。
- `pi-agent build`：TypeScript build success。
- `control-plane-java test`：8 tests passed。
- `control-plane-java build`：Maven package success。
- `web test`：13 tests passed。
- `web build`：TypeScript + Vite build success。
- `git diff --check`：exit code 0。

## 结论

`code_reference` 已升级为 `pi-agent` 可控的结构化输出链路：`pi-agent -> Java planning -> conversation events`。这为后续 `pi-coding-agent` 的 resource/tool/session 扩展提供了稳定接口，不再依赖 Java 侧命令字符串猜测。

## 提交记录

- commit：`f31a3ea`（`feat: integrate pi-agent structured code references`）
- 分支：`codex/coze-mvp-foundation`
