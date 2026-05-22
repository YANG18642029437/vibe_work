# 项目上下文

`vibe_work` 是用于实现和验证“Coze Code 风格用户工作台 + Java control-plane + OpenSandbox 容器执行层 + 容器内 Agent Dialog + Codex/Claude coding agent”的本地实验项目。

## 当前主线

- 第一阶段目标是构建 OpenSandbox 原生 sandbox MVP。
- Java `control-plane` 通过 OpenSandbox 官方 JVM SDK 创建、查询、续期、删除 sandbox，并解析 `agent-dialog` endpoint。
- 容器内 `agent-dialog` 负责与 Codex/Claude/fake provider 通信，并向 Web 输出统一事件流。
- Web 运行期消息、SSE、workspace 文件、transcript、approval、权限模式和模型切换直接访问 sandbox 暴露的 `agent-dialog` 浏览器 API。

## 文档边界

- OpenSpec 是稳定能力事实和变更过程的唯一当前事实入口。
- `docs/modules/` 只记录模块代码入口、职责、命令、边界和相关 spec 导航。
- `docs/runbooks/` 记录运行、smoke 和排障。
- `docs/protocols/` 是迁移前的存量协议入口，已迁移协议只保留跳转说明。
- `docs/superpowers/` 是历史背景，不作为当前事实覆盖源码。
