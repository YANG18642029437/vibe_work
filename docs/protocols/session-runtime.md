# Session Runtime 协议

> 状态：已迁移。当前事实入口为 `../../openspec/specs/session-runtime/spec.md`。

## 迁移说明

Session Runtime 协议已经迁入 OpenSpec 能力规格：

- 当前规格：`../../openspec/specs/session-runtime/spec.md`
- 本次迁移 change：`../../openspec/changes/archive/2026-05-22-consolidate-docs-openspec-cli/`

本文件只保留旧路径兼容和迁移说明，不再维护完整协议正文。后续修改 Session Runtime 的 API、事件、状态、权限模式、模型切换或 transcript 分页时，必须更新 OpenSpec spec，并同步相关源码和测试。

## 短摘要

Session Runtime 描述 Web 打开项目工作台时，`control-plane`、sandbox 内 `agent-dialog` 和 Web 如何协作创建或恢复 sandbox runtime 与 agent-dialog session。

主链路：

```text
Web ProjectWorkspacePage
  -> control-plane POST /projects/{projectId}/runtime
    -> ensure sandbox
  -> Web receives ProjectRuntimeView
  -> agent-dialog POST /v1/sessions
  -> Web composes workspace session view
  -> Web directly calls agent-dialog browser API
```

`POST /projects/{projectId}/session` 短期作为兼容接口保留，但不再是工作台主链路。
