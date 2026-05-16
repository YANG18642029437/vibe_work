# AI 项目文档自进化设计

## 背景

`ai-project-docs` 已经能初始化 AI 友好的模块文档，但当前文档体系仍偏静态。随着 `control-plane`、`agent-dialog`、`web` 持续改造，AI 需要一个更稳定的“项目记忆层”：先读导航，再读模块事实，再读跨模块协议，再读运行验收，最后读历史任务原因。

## 目标

1. 将文档划分为 6 类：导航、模块事实、跨模块协议、运行验收、任务历史、研究参考。
2. 为跨模块协议建立 `docs/protocols/`，先覆盖 `AgentEvent` 和 session runtime。
3. 为运行验收建立 `docs/runbooks/`，先覆盖 smoke tests。
4. 为三个核心模块补 `TASKS.md`，作为模块任务历史入口。
5. 增加 `docs/.ai/doc-index.yaml`，让 AI 可以机器读取文档分类和入口。
6. 更新 `skills/ai-project-docs/SKILL.md`，把这些分类和自进化流程固化为后续维护规则。

## 非目标

1. 不引入向量库、RAG 服务或代码符号索引。
2. 不新增运行时代码。
3. 不把 `deploy/opensandbox` 和 `examples` 提升为 `docs/modules/*` 模块包。
4. 不把历史 spec/plan 改写成当前事实。

## 文档分类

| 类别 | 路径 | 作用 |
|---|---|---|
| 导航类 | `docs/INDEX.md`, `docs/MODULES.md`, `docs/.ai/*.yaml` | 告诉 AI 从哪里开始读 |
| 模块事实类 | `docs/modules/<module>/` | 描述当前模块职责、入口、边界、流程 |
| 跨模块协议类 | `docs/protocols/` | 描述多个模块共同遵守的协议 |
| 运行验收类 | `docs/runbooks/` | 描述本地运行、smoke、排查方式 |
| 任务历史类 | `docs/modules/<module>/TASKS.md`, `docs/summaries/`, `docs/handover/` | 解释为什么这样改 |
| 研究参考类 | `docs/research/` | 外部产品和参考系统调研 |

## 第一版落地

```text
docs/
├── protocols/
│   ├── README.md
│   ├── agent-event.md
│   └── session-runtime.md
├── runbooks/
│   ├── README.md
│   └── smoke-tests.md
├── modules/
│   ├── control-plane/TASKS.md
│   ├── agent-dialog/TASKS.md
│   └── web/TASKS.md
└── .ai/
    └── doc-index.yaml
```

## 自进化循环

每次重要开发完成后：

1. 读取源码、构建文件、测试结果和最新任务文档。
2. 判断影响范围：模块事实、跨模块协议、运行验收、任务历史、机器索引。
3. 更新受影响文档，不把历史设计写成当前事实。
4. 校验文档中引用的路径存在。
5. 把本次任务沉淀到相关模块的 `TASKS.md`。

## 验收标准

1. `docs/protocols/` 和 `docs/runbooks/` 有首版入口。
2. 三个核心模块都有 `TASKS.md`。
3. `docs/.ai/doc-index.yaml` 能列出文档分类和关键入口。
4. `docs/INDEX.md`、`README.md`、`skills/ai-project-docs/SKILL.md` 同步新分类。
5. 新文档不引用不存在的路径。
