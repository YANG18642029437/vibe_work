# 项目级 AI 对话入口完成总结

日期：2026-04-29
分支：`codex/coze-mvp-foundation`

## 目标

让用户在项目工作台中直接输入自然语言需求并触发 AI 规划/执行，不再要求先手动创建 task。

## 完成内容

1. Java control-plane 新增项目级入口：
   - `POST /projects/{id}/ai-chat`
   - 新增请求 DTO：`ProjectAiChatRequest`
   - 支持 `mode=run|plan`：
     - `run`：创建 task -> 规划 -> 执行 -> 返回 `planning + execution + sandbox`
     - `plan`：创建 task -> 规划 -> 返回 `planning`（不执行命令）

2. Java 控制器测试补齐：
   - `ProjectTaskControllerTest`
   - 覆盖 `run` 与 `plan` 模式行为差异（`plan` 不触发执行）

3. Web 项目对话入口接入：
   - 新增 `runProjectAiChat` API 封装。
   - `use-workbench-page` 新增项目级发送动作，成功后自动切换到新 task 并刷新对话、日志、文件。
   - 项目对话面板新增主按钮 `发送`。

4. Web 回归测试增强：
   - `App.test.tsx` 新增项目级 AI 对话用例。
   - 修复文本重复断言不稳定问题（对重复内容改为多匹配断言）。

## 验证记录

```bash
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web test -- App.test.tsx
bash ./scripts/with-env.sh pnpm --filter @vibe-work/web build
bash ./scripts/with-env.sh pnpm run test:control-plane-java
bash ./scripts/with-env.sh pnpm run build:control-plane-java
```

结果：

1. `web test`：`5 passed`。
2. `web build`：通过。
3. `control-plane-java test`：`BUILD SUCCESS`，新增控制器测试通过。
4. `control-plane-java build`：`BUILD SUCCESS`。

## 影响说明

1. 用户主路径已变为“项目级输入 -> 后台自动创建 task 并执行”，更接近 Coze 的对话式编程体验。
2. task 账本仍保留，便于后续文件/日志/部署能力复用与审计。
