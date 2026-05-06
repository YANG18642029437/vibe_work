# vibe_work

`vibe_work` 是一个本地实验项目，用于实现“Coze Code 风格用户工作台 + Java control-plane + 容器 Runtime Agent + K8s Sandbox 执行层 + 独立 pi-agent AI 规划服务”的最小可运行原型。

## 当前目标

当前主线从 `main` 重新设计实现方案，第一阶段采用 K8s Pod 原生 sandbox，但不只停留在 API demo：

```text
React Web 工作台
  -> Java control-plane
    -> PostgreSQL / MyBatis-Plus 保存项目、任务、sandbox、事件和部署占位元数据
    -> Kubernetes API 创建 sandbox Pod
      -> Pod 内运行 Go runtime-agent
        -> /workspace/projects/<projectId>
        -> 文件写入、文件读取、命令执行、日志读取
  -> 独立 pi-agent 规划服务
```

这个项目不是直接替代 Gas Town、LinkWork 或 Coze Coding，而是先验证一个更小的产品闭环：用户能创建项目、输入需求、触发 sandbox 执行、查看文件/日志/输出/预览入口，并让后续 AI Agent 能在同一条链路上接入。

## 参考方向

- Coze Runtime：云端 Agent 与容器 runtime-agent 分离。
- LinkWork：Workstation / Instance / Task，K8s 容器隔离，一岗位一镜像。
- Gas Town：任务账本、工作流、长期 crew 与临时 worker 的协作思路。

## 当前内容

- `AGENTS.md`：项目执行规则和维护边界。
- `docs/AI_CONTEXT.md`：AI 快速上下文，记录当前分支和接手顺序。
- `docs/superpowers/specs/2026-04-28-runtime-sandbox-design.md`：K8s Sandbox MVP 设计文档。
- `docs/superpowers/specs/2026-05-06-k8s-product-mvp-redesign-design.md`：从 `main` 重新设计后的产品化 K8s sandbox MVP 规格。
- `docs/superpowers/plans/2026-05-06-k8s-product-mvp-redesign.md`：重新设计后的实施计划。
- `docs/domains/redesign-implementation-roadmap.md`：长期主题入口，记录新路线的阶段边界。
- `docs/research/2026-04-28-coze-coding-workflow-summary.md`：Coze Coding 项目工作台体验总结，记录项目管理、AI 对话、容器工作区、预览和部署闭环。

## 当前状态

项目处于重新设计和实施计划沉淀阶段，尚未从新主线开始实现应用代码。旧分支的实现只作为参考，不直接批量迁入。
