# Task History

## 当前任务索引

| Date | Task | Summary | Related Files | Validation |
|---|---|---|---|---|
| 2026-05-07 | fake sandbox API | 建立项目、session、fake sandbox API 闭环 | `apps/control-plane/` | `docs/summaries/2026-05-07-task-2-control-plane-fake-sandbox-summary.md` |
| 2026-05-08 | yepanywhere hard cut | 对齐 yepanywhere session、runtime defaults、browser takeover 语义 | `apps/control-plane/`, `apps/agent-dialog/`, `apps/web/` | `docs/summaries/2026-05-08-yepanywhere-hard-cut-phase-f-summary.md` |
| 2026-05-10 | sandbox runtime single mode | 将 control-plane 真实运行态收敛为 `openSandbox`，Docker/K8s 只作为 OpenSandbox server 后端配置 | `apps/control-plane/` | `docs/superpowers/specs/2026-05-10-control-plane-opensandbox-single-mode-design.md` |
| 2026-05-10 | opensandbox workspace persistence | 真实 OpenSandbox sandbox 创建时挂载项目级 `pvc` workspace volume，Docker 映射 named volume，K8s 映射 PVC | `control-plane-opensandbox`, `control-plane-app` | `mvn -f apps/control-plane/pom.xml -pl control-plane-app -am test -Dtest=SandboxRuntimePropertiesTest -Dsurefire.failIfNoSpecifiedTests=false`; `mvn -f apps/control-plane/pom.xml -pl control-plane-opensandbox -am test -Dtest=AbstractOpenSandboxGatewayTest -Dsurefire.failIfNoSpecifiedTests=false` |

## 维护规则

- 改 control-plane API、DTO、OpenSandbox gateway、sandbox mode 配置时，在此登记任务。
- 重要任务可新增 `tasks/YYYY-MM-DD-<task>.md` 记录动机、改动、验证和后续风险。
- 当前事实以源码和测试为准，summary/handover 只解释历史原因。
