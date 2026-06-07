---
name: development-workflow-governance
description: Use when AI agent 正在处理可能涉及计划、实现、调试、验证、评审、发布或归档门禁的软件开发工作。
---

# 开发流程治理

## 目标

本 Skill 是跨项目通用的开发流程路由器。使用它时，先判断当前任务处于哪个开发阶段，再调用对应的指令、Skill 或 workflow。

它只负责“现在该走哪个流程”，不替代项目自己的 `AGENTS.md`、`CLAUDE.md`、`GEMINI.md`、README、OpenSpec 文档或具体执行 Skill。

## 总原则

1. 先识别阶段，再行动；不要从想法直接跳到实现。
2. 用户当前明确指令优先于本 Skill，但只决定任务目标、范围和是否推进；不能绕过项目硬规则、安全确认、破坏性操作确认或发布门禁。
3. 项目级规则优先于本 Skill；若项目规则与用户当前要求冲突，停止推进并询问用户如何取舍。
4. 当前 change、spec、plan 优先于临时猜测。
5. 本 Skill 只做路由；进入某个阶段后，遵守被调用 Skill 的内部规则。

优先级：

```text
安全规则 / 系统规则 / 破坏性操作确认
  > 用户当前明确指令
    > 项目级硬规则
      > 当前 change / spec / plan
        > 本 Skill
          > 具体执行 Skill 的默认建议
```

## 默认黄金路径

当用户没有指定其他流程，且任务是一个需要设计、实现、验证和发布的软件开发变更时，默认走以下阶段门：

```text
1. OpenSpec
   产出 change 文档、规格边界、设计说明和验收条件

2. gstack/autoplan
   审查目标、范围、接口、架构、风险、可行性和验收标准

3. Superpowers TDD
   通过测试优先循环实现：写失败测试 -> 运行测试 -> 写最小实现 -> 重构

4. gstack/review
   审查代码、diff、风险、回归、测试缺口和安全边界

5. QA / Browser Acceptance
   使用项目允许的浏览器、测试、构建、smoke 或健康检查完成验收

6. gstack/ship
   提交、推送、创建 PR，或进入发布/部署流程

7. OpenSpec archive / Save Context
   归档 change，将 delta 规范合入主规范，或保存当前上下文和剩余事项
```

轻量任务可以跳过完整黄金路径，例如错别字、注释、小文案、局部配置或不改变行为的低风险修正。跳过时仍需说明范围，并完成与风险匹配的验证。

这条路径是“阶段门”，不是单向流水线。任一阶段发现上游问题，都要回退到合适阶段修正。

## 自动推进规则

执行本 Skill 时，默认不要在每个阶段结束后停下来问“下一步”。只要满足以下条件，就应自动进入下一个未完成阶段：

- 当前阶段结果是“通过”或问题已修复并验证通过。
- 下一个阶段不需要用户新增业务决策、真实凭证、生产权限或付费资源。
- 下一个阶段不涉及破坏性操作、数据迁移、强制覆盖、重置历史、发布、部署、commit、push 或创建 PR。
- 用户没有明确要求暂停、只汇报状态、只设计不实现，或等待人工确认。
- 项目规则、当前 change、spec、plan 与用户当前要求没有冲突。

自动推进时，每个阶段仍必须读取或调用对应入口，留下“强制执行记录”，并在发现阻塞时立即停止说明原因。禁止把“自动推进”解释成可以跳过 OpenSpec、TDD、`gstack/autoplan`、`gstack/review`、QA 或其他当前任务要求的门禁。

`gstack/ship`、部署、归档、删除外部资源和不可逆操作默认不是自动推进范围；只有用户明确要求进入该阶段，且发布目标、分支、权限和风险都清楚时，才继续。

## 强制执行记录

执行本 Skill 时，不能只在脑内判断阶段。每进入一个阶段，都必须留下简短执行记录：

```text
阶段：<OpenSpec / gstack-autoplan / Superpowers-TDD / gstack-review / QA / ship / archive>
入口：<实际读取或调用的 Skill / 命令>
产物：<本阶段产生或检查的文件、测试、报告、PR 或结论>
结果：<通过 / 需修改 / 跳过>
```

如果跳过默认黄金路径中的任一阶段，必须记录：

- 跳过的是哪个阶段。
- 为什么跳过。
- 是否有用户明确授权。
- 用什么替代验证或替代门禁覆盖风险。

禁止用“已按流程处理”“已验证”“准备发布”等笼统表述替代阶段记录。

## 工具绑定清单

下表是默认黄金路径的硬绑定。除非项目规则或用户明确要求替换，否则阶段开始时必须读取或调用对应入口；不可只凭记忆复述流程。

| 阶段 | 必用入口 | 常用命令 / 调用方式 | 使用场景 | 产物 / 结果 |
|---|---|---|---|---|
| OpenSpec 探索 | `openspec-explore` | 读取该 Skill；必要时读取现有 `openspec/specs/`、README、项目规则 | 用户还在讨论方向、边界、方案、风险 | 问题、目标、边界、候选方案 |
| OpenSpec 立项 | `openspec-propose` 或 OpenSpec CLI | `openspec new <change-id>`、`openspec validate <change-id> --strict --no-interactive` | 新功能、新协议、跨模块改造、用户可见行为变化 | `proposal.md`、`design.md`、`tasks.md`、`specs/**/spec.md` |
| OpenSpec 实施 | `openspec-apply-change` | `openspec status --change <id> --json`、`openspec instructions apply --change <id> --json` | 用户说“开始实现”“继续 tasks”“下一步” | 当前 change、任务进度、上下文文件、已勾选 tasks |
| gstack 计划审查 | `autoplan` | `/autoplan`；若 slash 命令不可用，读取 `gstack-autoplan/SKILL.md` 并按其流程执行 | OpenSpec 产物完成后、写代码前 | review checklist、通过/需修改结论、上游文档修正项 |
| Superpowers TDD | `test-driven-development` | 读取 `superpowers:test-driven-development`；先写失败测试，再运行测试，再写实现 | 功能、bugfix、重构、行为变化 | RED 失败输出、GREEN 通过输出、最小实现 |
| Superpowers 调试 | `systematic-debugging` | 读取 `superpowers:systematic-debugging` | 报错、测试失败、行为异常、根因不明 | 复现、根因、修复、验证结果 |
| gstack 代码评审 | `review` | `/review`；若 slash 命令不可用，读取 `gstack-review/SKILL.md` 并按其流程执行 | 实现完成、进入 QA 前 | diff review、缺陷/风险/测试缺口、修复项 |
| QA / 浏览器验收 | `browse`、`qa`、`qa-only`，以及项目等价验收流程 | 默认先读取 `gstack-browse/SKILL.md` 并用 `browse` 做自动浏览器验收；需要更完整 QA 时再叠加 `qa` / `qa-only` 或项目 smoke | UI、浏览器、端到端、smoke、健康检查 | gstack-browse 报告、截图/交互记录、smoke 结果、失败复现或通过结论 |
| 发布 | `ship` | `/ship`；若 slash 命令不可用，读取 `gstack-ship/SKILL.md` 并按其流程执行 | 需要 commit、push、PR、release、deploy | commit/PR/发布结果；`ship` 是唯一发布出口 |
| 部署验证 | `land-and-deploy`、`canary` | 按 gstack 对应 Skill 执行 | PR 合并后、生产/准生产部署后 | CI/deploy/canary 结果 |
| 归档 | `openspec-archive-change`、`context-save` | `openspec archive <change-id>` 或读取归档 Skill；必要时 `/context-save` | change 完成、需要沉淀稳定事实或保存现场 | specs 合并、change 归档、上下文恢复记录 |

### 三套体系的职责边界

- OpenSpec：管理“需求、设计、规格、任务、归档”。它决定要做什么和完成条件。
- Superpowers：管理“人的工程方法”。它决定 TDD、调试、计划执行、完成前验证等工作方式。
- gstack：管理“门禁和交付”。它决定计划审查、代码评审、QA、ship、deploy、canary 等工程出口。

不要让三套体系互相替代：

- 有 OpenSpec 不等于通过了 `gstack/autoplan`。
- 有 TDD 测试通过不等于通过了 `gstack/review`。
- 有单元测试通过不等于完成了 QA / Browser Acceptance。
- 有本地验证不等于可以跳过 `ship`。

### QA / Browser Acceptance 规则

- 默认浏览器自动验收入口是 `gstack-browse`（Skill 名：`browse`）。只要任务涉及 Web UI、页面交互、localhost 预览、表单、按钮、路由、toast、弹窗、视觉状态或浏览器可见行为，就应先考虑它。
- `qa` / `qa-only` 适合更完整的系统化 QA；`browse` 适合快速、可观察、可复现的浏览器路径验证。
- 如果项目规则明确禁止使用 `gstack-browse`，或用户明确要求只用项目指定验收方式，才可以跳过 `gstack-browse`；跳过必须写入“强制执行记录”，并说明被哪条项目规则或用户指令替代。
- QA 阶段可以叠加工具，但只能有一个主门禁。`browse`、`qa`、`qa-only` 或项目 smoke 应覆盖不同风险面；不要为同一浏览器路径重复生成多套同类 checklist。
- 禁止把 `pnpm test`、typecheck 或后端单测当成 Browser Acceptance 的替代品。

### OpenSpec 产物质量要求

OpenSpec 是正式变更记录，不是临时备忘。创建或更新 OpenSpec 文件时必须满足：

- 语言遵守项目规则；项目文档要求中文时，`proposal.md`、`design.md`、`tasks.md` 和 delta `spec.md` 的说明文字都应使用中文。OpenSpec 解析关键字可以保留英文，例如 `ADDED Requirements`、`Requirement`、`Scenario`、`WHEN`、`THEN`。
- `tasks.md` 不应只是薄 checklist。对于多步开发任务，应采用类似 superpowers plan 的结构：`Goal`、`Architecture`、`Tech Stack`、`File Structure`、分阶段 `Tasks`、`Verification`、剩余治理门禁。
- 已完成的实现任务可以勾选；未执行的治理门禁必须保持未勾选，不能为了“看起来完成”把 `gstack/autoplan`、`gstack/review`、QA 或 `ship` 标为完成。
- 如果实现中发现任务拆分不足，应先更新 `tasks.md`，再继续执行。

常见回退：

- `gstack/autoplan` 发现目标、范围、接口、架构或验收不清：回到 OpenSpec 修改 proposal、design、specs 或 tasks。
- `Superpowers TDD` 发现设计不可实现、测试暴露需求矛盾或边界缺失：回到 OpenSpec 或计划审查阶段。
- `gstack/review` 发现代码缺陷、测试缺口、安全边界或可维护性问题：回到实现或计划阶段。
- `QA / Browser Acceptance` 发现跨模块回归、构建失败、浏览器验收问题或部署健康风险：回到实现、评审或计划阶段。
- `gstack/ship` 发现 diff、分支、权限、CI 或发布目标问题：回到验证、评审或计划阶段。

## 阶段路由

| 阶段 | 典型信号 | 使用入口 | 阶段完成条件 |
|---|---|---|---|
| 探索 | “想一下”“设计一下”“有没有方案”“比较一下” | `openspec-explore`、`brainstorming` | 问题、目标、边界和候选方案基本清楚 |
| 立项 | “正式做”“创建变更”“写 proposal”“建 spec” | `openspec-propose` | change/proposal/design/tasks 已建立或用户确认不需要 |
| 计划 | “拆任务”“实施计划”“怎么落地”“review plan” | `writing-plans`、`autoplan`、计划评审类 Skill | 任务顺序、验收点、风险和回滚方式清楚 |
| 实现 | “开始实现”“继续 tasks”“按计划做” | `openspec-apply-change`、`executing-plans`、`test-driven-development` | 代码或文档修改完成，并进入验证 |
| 调试 | “报错”“失败”“不工作”“找原因” | `systematic-debugging`、`investigate` | 根因明确，修复已验证或阻塞已说明 |
| 验证 | “确认能用”“跑测试”“验收”“QA” | `verification-before-completion`、`health`、`browse`、`qa`、`qa-only` | 必要测试、类型检查、构建、浏览器或人工验收完成 |
| 评审 | “review”“看 diff”“合并前检查” | `requesting-code-review`、`review` | 关键问题已修复或明确接受风险 |
| 发布 | “提交 PR”“push”“ship”“deploy”“上线” | `ship`、`land-and-deploy` | 代码已提交、推送、创建 PR 或完成部署验证 |
| 归档 | “完成这个 change”“归档”“保存上下文” | `openspec-archive-change`、`context-save` | 稳定事实已沉淀，后续上下文可恢复 |

## 可用性与降级

表中的入口只有在当前环境已安装、当前项目允许、且用户没有指定其他方式时才使用。

如果某个入口不可用：

- OpenSpec 不可用：使用项目现有的 proposal、design、spec、issue、ADR、README 或计划文档作为等价记录。
- superpowers 不可用：按同等方法论执行，例如先设计、先写计划、TDD、系统性调试、完成前验证。
- gstack 不可用：使用项目已有的测试、QA、review、ship、CI/CD 或发布流程替代。
- 没有等价流程：先说明缺口，再选择最小安全路径；不要伪造已经执行过的流程。

## 四个避坑要点

1. 不要重复门禁：同一阶段只保留一个主门禁。已有 `gstack/autoplan` 审计划时，不再另造一套计划审查清单；已有 `gstack/review` 审代码时，不再另造一套代码审查流程。需要叠加工具时，只补充不同风险面，例如自动浏览器验收后再做项目 smoke。
2. `specs/` 是唯一真相源：当 OpenSpec 可用时，稳定事实以 `specs/` 为准；正在施工的变化以 active change 的 proposal、design、tasks 和 delta specs 为准。其他文档只能解释背景，不覆盖这些事实。
3. `ship` 是唯一发布出口：需要提交、推送、PR、release 或 deploy 时，统一进入 `gstack/ship` 或项目等价发布流程，不在普通实现、验证或评审阶段顺手发布。
4. TDD 只有三个例外：一次性原型、生成代码、纯配置文件。除此之外，功能、bugfix、重构和行为变化默认先写失败测试。

## 分流规则

### 探索阶段

当用户还在讨论方向、方案、产品边界、技术取舍或不确定目标时，停留在探索阶段。可以读取项目上下文和现有文档，但不要写实现代码。

如果讨论开始收敛，询问是否进入立项或计划阶段。

### 立项阶段

以下情况优先创建 OpenSpec change 或等价的正式变更记录：

- 新功能、新协议、新模块或跨模块改造。
- 会影响用户可见行为、数据模型、安全边界或发布流程。
- 需要多步实施、迁移、回滚或跨团队交接。

以下情况可以走轻量路径：

- 错别字、注释、小文案、局部样式或不改变行为的配置修正。
- 用户明确要求快速修补，并且风险很低。

### 计划阶段

计划必须回答：

- 要改什么，不改什么。
- 任务顺序是什么。
- 每一步如何验证。
- 失败、回滚或延期时怎么办。

计划不清楚时，不要进入实现阶段。

### 实现阶段

实现前先确认是否需要测试先行。功能、bugfix、重构或行为变化默认使用 TDD；一次性原型、生成代码、纯配置文件可以走例外路径。若项目规则另有要求，以项目规则为准。

实现中保持范围收敛，只修改完成当前任务所需的文件。遇到无关问题，记录为后续事项，不顺手扩大改造。

### 调试阶段

不要先猜修复。先收集现象、复现路径、日志、最近变更和最小失败案例；根因不明确时，不要写修复代码。

如果发现问题本质上是需求或设计不清，退回探索、立项或计划阶段。

### 验证阶段

验证方式由项目决定。优先运行与改动风险匹配的最小充分验证，例如单测、类型检查、lint、构建、smoke、浏览器或部署健康检查。

无法验证时，必须说明原因、已做的替代检查和剩余风险。

### 评审阶段

评审重点是缺陷、回归、测试缺口、安全边界、数据风险和可维护性。不要把评审变成代码风格闲聊。

评审发现的问题应先修复高风险项，再决定是否进入发布阶段。

### 发布阶段

发布前确认：

- 工作区只包含本次任务相关变更。
- 必要验证已完成。
- commit、push、PR、部署目标和权限都清楚。
- 涉及生产数据、破坏性操作或不可逆操作时，先询问用户。

发布只能通过 `gstack/ship` 或项目等价发布流程进入。用户可以要求发布，但仍必须进入发布阶段并使用发布出口；不要在实现、验证、评审阶段直接顺手 commit、push、开 PR 或 deploy。

### 归档阶段

完成正式 change 后，归档或沉淀稳定事实。若短期内还不能归档，保存当前状态、剩余任务和验证结果，方便后续恢复。

## 阶段转换规则

1. 从 OpenSpec 进入 `gstack/autoplan` 前，应已有明确的目标、范围、设计、接口、风险和验收条件。
2. 从 `gstack/autoplan` 进入实现前，应得到“可以实现”的结论；若结论是“需要修改”，先改上游文档或计划。
3. 从实现进入代码评审前，应有可检查的产物：测试、代码、文档、配置或迁移。
4. 从代码评审进入 QA 或验收前，应已处理高风险问题，或明确接受剩余风险。
5. 从 QA 或验收进入发布前，应能说明验证命令、结果、失败项和剩余风险。
6. 从发布进入归档前，应确认哪些事实已经稳定，哪些事项仍需后续跟进。

## 停止并询问用户

遇到以下情况时，不要自行推进：

- 范围不清，可能有两种以上合理解释。
- 要执行破坏性操作、数据迁移、强制覆盖、重置历史或删除资源。
- 需要真实凭证、token、secret、生产权限或付费资源。
- 要进入 `gstack/ship`、部署、归档、commit、push 或创建 PR，但用户没有明确要求，或发布目标、环境、分支、权限、回滚策略不明确。
- 项目规则与用户当前要求冲突。

## 常见错误

- 跳过探索和计划，直接写代码。
- 把本 Skill 当成具体项目规范。
- 在没有根因时修 bug。
- 写完代码后才想起验证。
- 每跑完一个非阻塞门禁就停下来问“下一步”，导致流程被人为打断。
- 发布前没有检查 diff、分支、远程和未提交文件。
- 将 OpenSpec、superpowers、gstack 混成一套流程，而不是按阶段调用。
- 为同一阶段重复创建多个门禁，导致 AI 在 checklist 之间空转。
- 绕过 specs、ship 或 TDD 例外规则，临时创造“更方便”的流程。
