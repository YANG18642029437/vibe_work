# 用户交互前后端产品范围治理总结

日期：2026-04-28

## 需求

用户补充要求：`vibe_work` 不仅要做 Runtime Agent，还要做页面实现、项目创建等“和用户交互的前后端项目”。目标仍是最终达到 Coze Code / Coze Coding 风格的可用效果，用户只做最终验收。

## 完成内容

- 更新 `vibe-work-agent` heartbeat automation prompt，把持续目标改为“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”。
- 在 `AGENTS.md` 中固化：后续需求不能只停留在 Runtime Agent 或 control-plane API，凡是影响用户工作流的阶段都必须考虑前端页面、后端 API、页面验证和文档留痕。
- 在 `README.md` 中更新项目定位、当前目标、参考方向、当前内容和状态。
- 更新 Coze 风格路线图，把下一阶段明确为 `apps/web` 用户前端工作台基础壳。
- 新增设计文档：`docs/superpowers/specs/2026-04-28-user-facing-product-scope-design.md`。
- 新增执行计划：`docs/superpowers/plans/2026-04-28-user-facing-product-scope.md`。
- 更新 plan 和 summary 索引。
- 更新 handover，明确下一步优先实现用户前端工作台，而不是继续只补底层 API。

## 验证记录

本阶段是治理规则、路线图和自动化 prompt 更新，不涉及业务代码逻辑。按项目规则仍执行轻量代码验证：

```bash
git diff --check
pnpm --filter @vibe-work/control-plane test
pnpm --filter @vibe-work/control-plane build
cd apps/runtime-agent
PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...
```

结果：

- `git diff --check`：exit code 0。
- `pnpm --filter @vibe-work/control-plane test`：exit code 0，`tests 27`、`pass 27`、`fail 0`。
- `pnpm --filter @vibe-work/control-plane build`：exit code 0，`tsc -p tsconfig.json` 执行成功。
- `PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...`：exit code 0，输出 `ok vibe.work/runtime-agent (cached)`。

本阶段未修改前端页面代码，也未修改 sandbox 执行链路，因此不新增 Browser Use 页面验证或 Docker/K8s 级验证。后续 `apps/web` 前端阶段必须补充页面可用性验证。

## 下一步

进入用户前端工作台基础阶段：

1. 为 `apps/web/` 写设计文档和执行计划。
2. 选择贴合当前仓库的前端技术栈。
3. 实现项目列表、项目创建、项目工作台骨架。
4. 接入已有 Project / Task / Task run / Task logs API。
5. 启动本地页面并使用 Browser Use 或等价方式验证主路径。
