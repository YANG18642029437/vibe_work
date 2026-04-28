# vibe_work

`vibe_work` 是一个本地实验项目，用于实现“云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的最小可运行原型。

## 当前目标

第一版采用 K8s Pod 原生方案：

```text
TypeScript/Node 控制面
  -> Kubernetes API 创建 sandbox Pod
  -> Pod 内运行 Go runtime-agent
  -> 控制面调用 runtime-agent 写文件、读文件、执行命令、读取日志
  -> 控制面删除 sandbox Pod
```

这个项目不是直接替代 Gas Town 或 LinkWork，而是先验证一个更小的执行链路：每个任务都可以拥有独立容器 sandbox，AI Agent 或控制面只能通过 runtime-agent 与容器交互。

## 参考方向

- Coze Runtime：云端 Agent 与容器 runtime-agent 分离。
- LinkWork：Workstation / Instance / Task，K8s 容器隔离，一岗位一镜像。
- Gas Town：任务账本、工作流、长期 crew 与临时 worker 的协作思路。

## 当前内容

- `AGENTS.md`：项目执行规则和维护边界。
- `docs/superpowers/specs/2026-04-28-runtime-sandbox-design.md`：K8s Sandbox MVP 设计文档。
- `docs/research/2026-04-28-coze-coding-workflow-summary.md`：Coze Coding 项目工作台体验总结，记录项目管理、AI 对话、容器工作区、预览和部署闭环。

## 当前状态

项目处于设计和调研沉淀阶段，尚未开始实现代码。
