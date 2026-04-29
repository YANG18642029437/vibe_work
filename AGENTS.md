# vibe_work — AGENTS.md

## 上下文链

- 所属分类：`/Users/yangyongxiang/Desktop/code/my_workspace`
- 父级规则路径：`/Users/yangyongxiang/Desktop/code/my_workspace/AGENTS.md`
- 同级项目清单：`answift`、`app_center`、`data_board`、`skill_factory`、`skills_hub`
- 关联参考目录：
  - `/Users/yangyongxiang/Desktop/code/github/LinkWork`
  - `/tmp/gastown-analysis`
  - `/Users/yangyongxiang/Downloads/coze-cli-source`
- 关联参考仓库：
  - `https://github.com/badlogic/pi-mono`

## 项目定位

`vibe_work` 是用于实现和验证“面向用户交互的 Coze Code 风格前后端产品 + 独立 pi-agent AI 规划服务 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的本地实验项目。

第一阶段目标是构建一个 K8s 原生 sandbox MVP：控制面创建 Pod，Pod 内运行 runtime-agent，控制面通过 HTTP 调用 runtime-agent 完成文件操作、命令执行、日志读取和 sandbox 销毁。最终产品目标必须继续向用户可操作的前后端体验推进：项目创建、项目列表、自然语言/AI 对话入口、任务中心、工作区文件与日志视图、预览入口和部署入口。

## 助手工作规则

- 修改代码前先查看本文档和 `docs/AI_CONTEXT.md`；只有当前任务需要细节时，再按 `docs/AI_CONTEXT.md` 的文档地图读取 `docs/domains/` 主题文档。历史 `spec/plan/summary/research` 明细在 `docs/archive/2026-04/`，除非要追溯原始验证记录，不要全量加载。
- 实现前必须先完成设计文档和实施计划，避免边写边扩散范围。
- 每个需求必须遵守主监督 Agent 与交付治理闭环：设计文档、执行 plan、总结文档、测试/验证记录和 handover 留痕；涉及 sandbox 执行链路的代码变更必须执行 Docker 或 K8s 级验证，除非在总结文档中明确记录无法执行原因和替代验证。
- 每个阶段完成后必须执行 `git commit` 并 `git push` 到当前远端分支；如果因网络、权限或远端状态无法推送，必须在总结文档和 handover 中记录原因、当前 commit hash 和恢复推送命令。
- 用户默认只做最终结果验收；主监督 Agent 必须自主制定计划、拆分任务、调用子智能体、实现、测试、总结、提交和推送。除非遇到无法从本地上下文或 Coze 参考中判断的高风险选择，不要在中间过程等待用户确认。
- 最终目标是达到 Coze Code/Coze Coding 风格的可用效果；如对 Coze 的项目创建、AI 对话、容器工作区、预览、部署或日志体验不清楚，应使用 Browser Use 打开 `https://code.coze.cn/home` 观察，并转化为本项目可验证的最小实现。
- 后续需求不能只停留在 Runtime Agent 或 control-plane API；凡是会影响用户工作流的阶段，都必须同步考虑用户交互前端、后端 API、页面可验证路径和文档留痕。
- 子智能体只能处理边界清晰且互不冲突的任务，结果必须由主监督 Agent 复核 diff、文档和测试记录后再视为完成。
- 项目内新增长期文档时，应在 `README.md` 或相关上级索引中登记。
- 优先保持 MVP 小而闭环，不提前引入复杂认证、多租户、前端大屏或完整工作流平台。
- 参考 LinkWork、Gas Town、Coze Runtime 的概念时，应转化为本项目可验证的最小实现，不直接照搬复杂架构。
- Java + MyBatis-Plus 约束：简单 CRUD 可使用 BaseMapper/Wrapper；复杂 SQL（多条件动态拼接、多表/子查询、窗口/聚合、`limit/order` 组合等）必须落在 `resources/mapper/*.xml`，禁止在 Java 代码中堆砌 SQL 语句。
- 本地开发、构建、测试与脚本执行时，优先使用仓库根目录 `.env` 作为配置来源；应先通过 `scripts/with-env.sh` 或等价方式加载 `.env`，仅在 `.env` 未定义某配置时回退系统环境变量。
- AI planning 长期由 `apps/pi-agent` 负责；provider base URL、model、API key 等模型配置只进入 `pi-agent` 环境变量或本地 `.env`，Java control-plane 和前端不得直接持有 provider key。Java 仅通过 `PI_AGENT_BASE_URL` 调用 `pi-agent` 领域 API，并保留 rule-based 兜底。
- 涉及 `apps/pi-agent` 架构演进、runtime/session/tools/resources/Dashboard 或 Agent Host 能力时，必须把 `https://github.com/badlogic/pi-mono` 作为一手架构参考，并结合 `/Users/yangyongxiang/Downloads/coze-cli-source/lib/__templates__/pi-agent` 转化为本项目的小闭环实现。优先对齐 `pi-mono` 的包边界与概念：`pi-ai`、`pi-agent-core`、`pi-coding-agent`、resource loader、session/transcript、tool registry、streaming events；不得把 pi-agent 退化成散落在 Java 中的 prompt/provider 代码，也不得一次性照搬完整复杂平台。

## 输出规则

- 项目文档、说明和计划使用中文。
- 代码、API 路径、配置键名、命令、专有名词可以保留英文。
- 涉及密钥、Token、API key 时禁止硬编码进仓库，优先使用环境变量或 Kubernetes Secret。

## 目录约定

- `docs/superpowers/specs/`：设计文档。
- `docs/superpowers/plans/`：执行计划文档。
- `docs/domains/`：合并后的长期主题文档，优先作为 AI 和新会话加载入口。
- `docs/archive/`：历史设计、计划、总结、调研原始明细归档，只在审计或追溯时读取。
- `docs/research/`：外部产品、竞品和参考系统的体验总结与调研记录。
- `docs/handover/`：可中断接手文档，记录当前进度、阻塞点、下一步操作命令。
- `docs/summaries/`：需求完成总结、验证记录和下一步建议。
- `apps/web/`：面向用户的前端工作台，用于项目创建、任务/对话、文件/日志、预览和部署入口。
- `apps/pi-agent/`：独立 AI planning 服务，用于 `GET /healthz`、`POST /v1/planning/build`、provider 调用、prompt/schema/fallback 和后续 pi resources/runtime 扩展。
- `apps/control-plane-java/`：Java 控制面主工程（JDK 21，多模块）。
  - `control-plane-app`：Spring Boot 启动与 API 聚合模块。
  - `control-plane-common`：通用配置、异常、工具模块。
  - `control-plane-postgres-mybatis`：PostgreSQL + MyBatis-Plus 数据访问模块。
  - `control-plane-redis`：Redis 集成模块。
  - `control-plane-sandbox-core`：Sandbox 领域服务与接口模块。
  - `control-plane-k8s`：K8s 适配实现模块。
- `apps/runtime-agent/`：Go runtime-agent。
- `deploy/k8s/`：K8s 清单或模板。
- `examples/`：端到端演示脚本和样例任务。

## 目录记录

- `/Users/yangyongxiang/Desktop/code/my_workspace/vibe_work`
  - `apps`
    - `control-plane-java`
      - `control-plane-app`
      - `control-plane-common`
      - `control-plane-postgres-mybatis`
      - `control-plane-redis`
      - `control-plane-sandbox-core`
      - `control-plane-k8s`
    - `runtime-agent`
    - `pi-agent`
    - `web`
  - `deploy`
  - `docs`
  - `examples`
