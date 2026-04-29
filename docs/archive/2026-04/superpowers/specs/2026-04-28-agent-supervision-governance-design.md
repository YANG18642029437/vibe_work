# 主监督 Agent 与交付治理设计

日期：2026-04-28

## 背景

`vibe_work` 的目标不是一次性完成一个 demo，而是持续推进“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的完整本地实验项目。为了避免长任务中断后丢失上下文，也为了让多个子智能体可以在清晰边界内工作，需要建立一个主监督 Agent 工作机制。

该机制不引入复杂平台能力，不改变当前 K8s Sandbox MVP 的技术路线。它只规定项目如何被持续推进、如何拆分需求、如何留存文档、如何测试和如何交接。

## 目标

1. 设置一个持续唤醒的主监督 Agent，定期检查项目状态并推进未完成目标。
2. 每个需求必须形成设计文档、执行 plan 文档和总结文档。
3. 每次实现后必须执行测试或验证命令，并把命令、结果、阻塞点记录到文档中。
4. 子智能体只能处理边界清晰、互不冲突的任务，主监督 Agent 负责复核结果。
5. 所有长期文档必须能从 `README.md` 或相关目录索引追踪到。
6. 每个阶段完成后必须提交并推送当前分支，确保阶段成果进入远端仓库。
7. 用户默认只做最终验收，主监督 Agent 负责中间计划、执行、测试、总结、提交和推送。
8. 最终项目效果对齐 Coze Code/Coze Coding；如缺少体验细节，主监督 Agent 使用 Browser Use 观察 `https://code.coze.cn/home` 后转化为本项目的最小可验证实现。
9. 用户交互前端、项目创建、任务/对话、文件/日志、预览和部署入口都属于最终交付范围，不能只推进 Runtime Agent 或底层 API。
10. 涉及 `apps/pi-agent` 架构演进时，主监督 Agent 必须把 `https://github.com/badlogic/pi-mono` 作为一手架构参考，并结合 Coze `pi-agent` 模板转化为本项目可验证的小闭环。

## 非目标

- 不实现独立的任务调度平台。
- 不实现多租户 Agent 管理系统。
- 不一次性实现完整商业平台；但用户前端工作台已经纳入后续阶段目标。
- 不把定时任务结果写入外部 SaaS。
- 不让子智能体绕过设计、计划、测试和总结要求。

## 角色设计

### 主监督 Agent

主监督 Agent 由 Codex app 的 heartbeat automation 唤醒，自动化 ID 为 `vibe-work-agent`。

每次唤醒时执行以下检查：

1. 阅读 `AGENTS.md`、`README.md`、`docs/superpowers/specs/`、`docs/superpowers/plans/`、`docs/handover/`。
2. 查看 `git status`，识别是否存在未完成或用户手动改动。
3. 检查最近总结文档和接手文档，确认当前目标、阻塞点和下一步。
4. 选择一个最小可验证任务继续推进。
5. 如需实现代码，先确认已有对应设计和 plan；没有则先补文档。
6. 实现后运行测试，把结果写入总结和 handover。
7. 阶段完成后提交并推送当前分支。
8. 遇到 Coze 风格目标不清楚时，使用 Browser Use 观察 Coze，而不是把问题抛给用户做中间决策。
9. 遇到 `pi-agent` runtime、session、tools、resources、streaming events 或 Dashboard 设计不清楚时，先阅读 `https://github.com/badlogic/pi-mono`、`/Users/yangyongxiang/Downloads/coze-cli-source/lib/__templates__/pi-agent` 和本项目 `pi-agent` 设计文档，再形成设计/plan。

### 子智能体

子智能体只承担可隔离任务，例如：

- 为 control-plane 增加一个独立测试文件。
- 为 runtime-agent 增加一个明确的边界用例。
- 调研某个参考系统并输出摘要。
- 检查某份 plan 是否覆盖了 spec。

子智能体不能直接决定项目方向，不能修改互相重叠的文件，不能绕过主监督 Agent 的复核。

### 用户

用户默认承担最终验收角色，只检查阶段结果是否达到预期。除非涉及密钥、账号、外部付费资源、破坏性操作或无法通过 Coze 参考判断的高风险产品取舍，主监督 Agent 不应等待用户参与中间决策。

## 文档链路

每个需求使用四类文档闭环：

```text
设计文档
  -> docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md

执行计划
  -> docs/superpowers/plans/YYYY-MM-DD-<topic>.md

完成总结
  -> docs/summaries/YYYY-MM-DD-<topic>-summary.md

接手状态
  -> docs/handover/YYYY-MM-DD-<topic>-active-context.md
```

对于短需求，接手状态可以继续写入当前活跃 handover 文档，但仍需在总结文档中记录本轮范围和验证结果。

## 执行流程

```text
新需求进入
  -> 主监督 Agent 判断范围
  -> 创建或更新设计文档
  -> 创建或更新执行 plan
  -> 拆分可并行子任务
  -> 子智能体执行互不冲突的任务
  -> 主监督 Agent 复核 diff 和测试结果
  -> 运行测试；涉及前端页面时做页面可用性验证，涉及 sandbox 执行链路时做 Docker 或 K8s 验证
  -> 写入总结文档和 handover
  -> 更新 README 或目录索引
  -> git commit
  -> git push
  -> 用户最终验收
```

## 测试与验证要求

每个代码需求至少包含一项基础验证：

- `pnpm --filter @vibe-work/control-plane build`
- 在 `apps/runtime-agent` 下执行 `go test ./...`
- 在 `apps/runtime-agent` 下执行 `go build ./...`
- 针对新增行为的单元测试或集成测试

涉及 sandbox 执行链路的代码变更必须额外包含至少一项运行级验证：

- 构建 runtime-agent Docker 镜像。
- 启动 control-plane 后执行 `pnpm demo`。
- 在本地 K8s 中执行 sandbox create/write/exec/logs/delete smoke test。

纯文档变更可以不执行 Docker 或 K8s 验证，但必须记录执行的文档检查、构建或单元测试。若本地 Docker 或 K8s 不可用，必须在总结文档中记录不可用原因、已执行的替代验证和恢复测试命令。

## 状态记录

总结文档必须包含：

- 本轮目标。
- 已完成内容。
- 修改文件。
- 验证命令与结果。
- 未完成事项。
- 下一步建议。

handover 文档必须保持可中断接手，至少记录：

- 当前分支。
- 当前目标。
- 最近完成事项。
- 阻塞点。
- 下一步命令。
- 最近一次阶段提交和推送状态。

## Git 提交与推送要求

每个阶段完成后，主监督 Agent 必须执行：

```bash
git status --short -uall
git add <本阶段相关文件>
git commit -m "<type>: <stage summary>"
git push origin <current-branch>
```

提交前必须先完成本阶段要求的测试和文档更新。推送失败时不得把阶段标记为远端完成，必须在 summary 和 handover 中记录失败原因、已生成的 commit hash、远端分支名和恢复命令。

## 成功标准

1. 主监督 Agent 定时任务已启用。
2. 新增需求都有 spec、plan、summary 三类文档。
3. README 或目录索引可以找到新增长期文档。
4. 每次实现都能从总结文档追溯到测试命令和结果。
5. 子智能体工作结果由主监督 Agent 复核后再进入完成状态。
6. 每个阶段完成后都有对应本地 commit，并已 push 到当前远端分支，或清楚记录了推送失败的恢复步骤。
7. 用户可以只看最终验证结果和远端提交记录，不需要参与中间执行过程。
