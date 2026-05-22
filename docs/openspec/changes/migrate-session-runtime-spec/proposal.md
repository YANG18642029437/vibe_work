# 迁移 Session Runtime 规格

## 背景

`docs/protocols/session-runtime.md` 记录了 Web、control-plane 和 agent-dialog 的工作台运行期契约，是跨模块高频协议。文档治理已经规定新的稳定能力事实优先沉淀到 `docs/openspec/specs/`，因此需要先迁移一个核心协议作为第二轮试点。

## 目标

- 新增 `docs/openspec/specs/session-runtime/spec.md`，作为 Session Runtime 的当前事实入口。
- 将原 `docs/protocols/session-runtime.md` 收敛为迁移说明和跳转入口。
- 更新 `docs/openspec/specs/README.md` 和 `docs/protocols/README.md` 的迁移状态。

## 非目标

- 本次不修改源码。
- 本次不迁移其他协议。
- 本次不删除 `docs/protocols/` 目录。
