# AI 项目文档初始化设计

## 1. 背景

`vibe_work` 已经进入多模块 MVP 阶段，当前仓库包含 Java `control-plane`、TypeScript `agent-dialog`、React `web`、OpenSandbox 部署脚本、smoke 示例脚本，以及多轮 spec、plan、summary、handover 文档。

仓库内已存在项目级 skill：`skills/ai-project-docs/SKILL.md`。该 skill 规定了 AI 友好文档体系的推荐结构，包括 `docs/INDEX.md`、`docs/MODULES.md`、`docs/modules/<module-id>/` 和 `docs/.ai/module-index.yaml`。当前仓库还没有这些入口文档和机器索引，后续 AI 接手时仍需要反复扫描 README、设计文档和源码。

本次初始化目标是建立一套小而完整的 AI 项目文档首版，让后续修改可以从清晰入口进入，而不是把 README 或历史 spec 当作唯一导航。

## 2. 目标

1. 建立全局文档入口，说明当前事实、阅读顺序和历史文档边界。
2. 建立核心模块清单，让 AI 能快速判断模块职责、路径、入口、命令和文档位置。
3. 为 3 个核心代码模块建立模块文档包：
   - `control-plane`
   - `agent-dialog`
   - `web`
4. 为关键模块补充架构与核心流程说明：
   - `docs/modules/control-plane/ARCHITECTURE.md`
   - `docs/modules/control-plane/FLOWS.md`
   - `docs/modules/agent-dialog/ARCHITECTURE.md`
   - `docs/modules/agent-dialog/FLOWS.md`
   - `docs/modules/web/ARCHITECTURE.md`
   - `docs/modules/web/FLOWS.md`
5. 生成 `docs/.ai/module-index.yaml`，作为机器可读模块索引。
6. 在仓库 `README.md` 登记新增长期文档入口。

## 3. 非目标

1. 不修改 Java、TypeScript、React 运行时代码。
2. 不补齐 `post-yepanywhere` 计划里未完成的 runtime access token。
3. 不为 `deploy/opensandbox` 和 `examples` 建立独立 `docs/modules/*` 文档包。
4. 不把源码整段复制进文档。
5. 不把历史设计文档重写为当前实现事实。
6. 不记录密钥、Token、API key 或真实凭证。

## 4. 模块范围

本次只把长期演进的核心代码模块作为 `docs/modules/<module-id>/` 文档包。

| 模块 | 路径 | 类型 | 建包原因 |
|---|---|---|---|
| `control-plane` | `apps/control-plane` | Java backend | 持有项目、session、sandbox 生命周期与 OpenSandbox SDK 边界 |
| `agent-dialog` | `apps/agent-dialog` | TypeScript runtime service | 持有容器内 session、provider、SSE、workspace 文件、transcript、approval |
| `web` | `apps/web` | React frontend | 持有项目管理页、工作台、agent-dialog 直连、文件与 preview UI |

`deploy/opensandbox` 和 `examples` 只在全局文档和模块流程里引用：

- `deploy/opensandbox` 是 OpenSandbox 镜像和启动脚本支撑目录。
- `examples` 是端到端 smoke 和验收脚本支撑目录。

它们暂时不作为独立模块建包，避免文档树过度展开。

## 5. 文档结构

初始化后目标结构：

```text
docs/
├── INDEX.md
├── MODULES.md
└── modules/
    ├── control-plane/
    │   ├── README.md
    │   ├── ARCHITECTURE.md
    │   └── FLOWS.md
    ├── agent-dialog/
    │   ├── README.md
    │   ├── ARCHITECTURE.md
    │   └── FLOWS.md
    └── web/
        ├── README.md
        ├── ARCHITECTURE.md
        └── FLOWS.md
└── .ai/
    └── module-index.yaml
```

## 6. 全局文档设计

### 6.1 `docs/INDEX.md`

`docs/INDEX.md` 是 AI 和人类的文档总入口，记录：

- 项目当前主线：Coze Code 风格用户工作台 + Java control-plane + OpenSandbox + 容器内 agent-dialog。
- 推荐阅读顺序：
  1. `README.md`
  2. `docs/INDEX.md`
  3. `docs/MODULES.md`
  4. 目标模块的 `docs/modules/<module-id>/README.md`
  5. 目标模块的 `ARCHITECTURE.md` / `FLOWS.md`
  6. 对应 spec、plan、summary、handover
- 当前事实与历史文档边界：
  - README、模块文档、最新 plan 的已完成项是当前事实入口。
  - `docs/superpowers/specs/` 是设计来源，不等同于全部已实现。
  - `docs/summaries/` 和 `docs/handover/` 是任务历史，不作为唯一当前状态。
- 支撑目录入口：
  - `deploy/opensandbox`
  - `examples`
  - `scripts`

### 6.2 `docs/MODULES.md`

`docs/MODULES.md` 用表格记录核心模块：

- 模块 id
- 路径
- 语言
- 类型
- 职责
- 入口
- 常用命令
- 文档包链接
- 依赖关系

支撑目录可在单独小节列出，但不进入 `docs/modules/*` 文档包。

### 6.3 `docs/.ai/module-index.yaml`

机器索引只登记 3 个核心模块：

- `control-plane`
- `agent-dialog`
- `web`

每个模块记录：

- `id`
- `path`
- `docs`
- `language`
- `type`
- `entrypoints`
- `test`
- `build`
- `run`
- `depends_on`
- `related_support_paths`

其中 `related_support_paths` 可引用 `deploy/opensandbox`、`examples`、`scripts`，但不把它们提升为模块。

## 7. 模块文档设计

### 7.1 `control-plane`

`README.md` 说明：

- Java 后台控制面。
- 负责项目、session、sandbox 生命周期。
- 通过 OpenSandbox 官方 JVM SDK 管理 sandbox。
- 不代理 agent-dialog 的 SSE、消息、文件 API。

`ARCHITECTURE.md` 说明：

- Maven 多模块结构：
  - `control-plane-app`
  - `control-plane-agent-session`
  - `control-plane-common`
  - `control-plane-opensandbox`
  - `control-plane-postgres-mybatis`
  - `control-plane-sandbox-core`
- controller、application、gateway、storage、config 的边界。
- fake sandbox 与 OpenSandbox gateway 的适配关系。

`FLOWS.md` 说明：

- 创建项目。
- 打开项目工作台并确保 session。
- fake runtime 与 OpenSandbox runtime 的 session 创建差异。
- preview descriptor 查询。
- smoke 验收路径。

### 7.2 `agent-dialog`

`README.md` 说明：

- 容器内 Agent Dialog 服务。
- 负责与 Codex app-server、Claude SDK、fake provider 通信。
- 对 Web 暴露消息、SSE、workspace 文件、transcript、approval API。

`ARCHITECTURE.md` 说明：

- `routes`
- `sessions`
- `providers`
- `events`
- `workspace`
- `security`
- 运行期状态目录 `.agent-state` 的边界。

`FLOWS.md` 说明：

- 创建或恢复 session。
- Web 发送消息到 provider。
- SSE subscribe、replay、live event。
- workspace 文件列表和读取。
- transcript 持久化与加载。
- approval 最小闭环。

### 7.3 `web`

`README.md` 说明：

- React + Vite + shadcn/ui 工作台。
- 负责项目管理首页、项目工作台、agent-dialog 直连 UI。

`ARCHITECTURE.md` 说明：

- `pages`
- `components/chat`
- `components/files`
- `components/preview`
- `hooks`
- `lib/api`
- `lib/agent-events`
- shadcn/ui 与 Tailwind 约束。

`FLOWS.md` 说明：

- 新建项目。
- 打开工作台并创建/恢复 session。
- SSE 连接与 transcript 合并。
- 发送消息、中断、approval 操作。
- 文件树和 preview 面板加载。

## 8. README 登记

仓库 `README.md` 的“当前内容”需要新增长期文档入口：

- `docs/INDEX.md`：AI 友好项目文档总入口。
- `docs/MODULES.md`：核心模块清单。
- `docs/modules/`：核心模块文档包。
- `docs/.ai/module-index.yaml`：机器可读模块索引。

README 只登记入口，不堆叠模块细节。

## 9. 质量规则

1. 文档使用中文。
2. 代码路径、命令、API 路径、配置键名保留英文。
3. 只记录关键入口、边界、流程、命令和修改约束。
4. 不确定内容标记为 `Needs verification`。
5. 不把旧设计文档里的未实现内容写成当前事实。
6. 文档要能支持 AI 在不全仓库扫描的情况下知道下一步该读哪里。

## 10. 验收标准

1. `docs/INDEX.md` 存在，并能说明当前文档阅读顺序。
2. `docs/MODULES.md` 存在，并覆盖 3 个核心模块。
3. `docs/modules/control-plane/`、`docs/modules/agent-dialog/`、`docs/modules/web/` 都包含 `README.md`、`ARCHITECTURE.md`、`FLOWS.md`。
4. `docs/.ai/module-index.yaml` 存在，只登记 3 个核心模块。
5. `README.md` 登记新增长期文档入口。
6. 不创建 `docs/modules/deploy-opensandbox/` 和 `docs/modules/examples-smoke/`。
7. 文档中不包含真实密钥、Token 或 API key。

## 11. 自检

- Placeholder scan：无 `TBD`、`TODO` 或空章节。
- Internal consistency：模块范围、目录结构、README 登记和验收标准一致，均只包含 3 个核心模块。
- Scope check：本设计只覆盖 AI 项目文档初始化，未扩展到运行时代码或 runtime token。
- Ambiguity check：`deploy/opensandbox` 和 `examples` 的处理方式已明确为支撑目录引用，不建模块文档包。
