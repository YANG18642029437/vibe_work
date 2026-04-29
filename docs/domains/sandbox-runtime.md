# Sandbox 与 Runtime 执行链路

## 定位

本主题合并 K8s sandbox、runtime-agent、命令执行、日志、workspace 文件和 HTML 预览能力。它是用户工作台背后的容器执行层。

## 架构

```text
Java control-plane
  -> Kubernetes API 创建 sandbox Pod
  -> kube-apiserver proxy 调用 Pod 内 runtime-agent
  -> runtime-agent 操作 /tmp/workspace 或可写 workspace
```

## Runtime Agent API

- `GET /healthz`：健康检查。
- `POST /files/write`：写入 workspace 文件。
- `GET/POST /files/read`：读取文件内容。
- `GET /files/list`：列出 workspace 文件。
- `POST /exec`：执行命令。
- `GET /logs`：读取日志快照。

## Control-plane Task 封装

用户主链路不直接调用 sandbox 原始 API，而是通过 task API：

- `POST /tasks/{id}/run-command`：创建或复用 sandbox 并执行命令。
- `GET /tasks/{id}/logs`：读取绑定 sandbox 日志。
- `GET /tasks/{id}/files/list`：读取 workspace 文件列表。
- `GET /tasks/{id}/files/read`：读取 workspace 文件内容。
- `POST /tasks/{id}/files/write`：按 task 写入 workspace 文件。
- `GET /tasks/{id}/preview`：读取 `index.html` 并渲染预览。

## 已验证能力

- 本地端到端 demo：create -> write -> exec -> logs -> delete。
- TTL GC K8s smoke：短 TTL sandbox 可被后台 GC 删除。
- task files smoke：命令生成文件后，文件列表和读取 API 可用。
- task preview smoke：生成 `index.html` 后 preview 返回 ready。
- runtime workspace 可写性探测与 `/tmp/workspace` 回退已加入。
- workspace storage management 文档已定义文件保存、新建文件路径和写入事件记录。

## 当前边界

- sandbox 删除后，workspace 文件和 runtime 日志不可假定仍可读取。
- 当前 preview 主要读取 `index.html`，不是完整开发服务器代理。
- runtime stdout/stderr 还不是逐行事件流。
- workspace 长期持久化、删除、重命名和版本快照仍未实现。

## 归档来源

- `docs/archive/2026-04/superpowers/specs/2026-04-28-runtime-sandbox-design.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-control-plane-ttl-gc-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-control-plane-ttl-gc.md`
- `docs/archive/2026-04/summaries/2026-04-28-control-plane-ttl-gc-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-run-command-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-run-command.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-run-command-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-logs-snapshot-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-logs-snapshot.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-logs-snapshot-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-workspace-files-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-workspace-files.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-workspace-files-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-28-task-html-preview-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-28-task-html-preview.md`
- `docs/archive/2026-04/summaries/2026-04-28-task-html-preview-summary.md`
- `docs/archive/2026-04/superpowers/specs/2026-04-29-task-workspace-storage-management-design.md`
- `docs/archive/2026-04/superpowers/plans/2026-04-29-task-workspace-storage-management.md`
- `docs/archive/2026-04/summaries/2026-04-29-task-workspace-storage-management-summary.md`
