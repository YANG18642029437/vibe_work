# 项目删除与持久化清理 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: 进入实现前必须使用 `superpowers:test-driven-development`。正式开发流程还必须按 `development-workflow-governance` 记录 OpenSpec、gstack/autoplan、TDD、gstack/review、QA / Browser Acceptance、ship 或跳过原因。

**Goal:** 增加项目删除能力，让 fake 模式删除项目时清理本地 workspace 目录；OpenSandbox/K8s 模式删除项目时停止 sandbox runtime，但不得把删除 sandbox 误认为 PVC 已删除。若官方 SDK/API 不支持独立 PVC 删除，必须返回明确失败并保留 metadata。

**Architecture:** 删除入口由 Web 调用 control-plane `DELETE /projects/{projectId}`。control-plane 以 `SandboxBinding` 为唯一删除依据，按 `runtime -> storage -> DB` 顺序编排。sandbox 层新增持久化存储清理抽象，fake gateway 删除 `local_path`，OpenSandbox gateway 只使用官方 SDK 能力：runtime 删除使用 `sandbox.kill()`，PVC 独立删除不受支持时返回 unsupported。

**Tech Stack:** Spring Boot、MyBatis-Plus、OpenSandbox 官方 JVM SDK、JUnit/MockMvc、React、TanStack Query、Vitest、Testing Library、OpenSpec。

---

## File Structure

- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/controller/ProjectController.java`  
  新增 `DELETE /projects/{projectId}`。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/ProjectBizService.java`  
  增加项目删除业务入口。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/biz/impl/ProjectBizServiceImpl.java`  
  转发删除请求到 service。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/ProjectService.java`  
  增加删除项目 service 契约。
- Modify: `apps/control-plane/control-plane-app/src/main/java/com/vibework/controlplane/service/impl/ProjectServiceImpl.java`  
  实现 runtime、storage、metadata 的删除编排。
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/interfaces/SandboxGateway.java`  
  增加持久化存储删除抽象。
- Modify: `apps/control-plane/control-plane-sandbox-core/src/main/java/com/vibework/controlplane/sandbox/impl/FakeSandboxGateway.java`  
  实现 fake `local_path` 目录删除。
- Modify: `apps/control-plane/control-plane-opensandbox/src/main/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGateway.java`  
  接入 OpenSandbox SDK `kill()`，并显式声明 PVC 独立删除 unsupported。
- Modify: `apps/web/src/lib/api/control-plane-client.ts`  
  增加 `deleteProject(projectId)`。
- Modify: `apps/web/src/pages/project-management-page.tsx`  
  增加删除 mutation、成功刷新、失败 toast。
- Modify: `apps/web/src/components/project/project-card-grid.tsx`  
  增加删除按钮和确认弹窗。
- Create: `apps/control-plane/control-plane-sandbox-core/src/test/java/com/vibework/controlplane/sandbox/impl/FakeSandboxGatewayTest.java`  
  覆盖 fake storage cleanup。
- Create: `apps/web/src/components/project/project-card-grid.test.tsx`  
  覆盖删除确认交互。
- Modify: `apps/control-plane/control-plane-app/src/test/java/com/vibework/controlplane/controller/ProjectControllerTest.java`  
  覆盖项目删除 API、metadata 清理和 cleanup 失败保留 metadata。
- Modify: `apps/control-plane/control-plane-opensandbox/src/test/java/com/vibework/controlplane/opensandbox/AbstractOpenSandboxGatewayTest.java`  
  覆盖 PVC cleanup unsupported 语义。

---

## Tasks

### Task 1: Control-plane TDD 红灯

- [x] 在 `ProjectControllerTest` 中添加 `DELETE /projects/{projectId}` 成功删除 fake workspace 的失败测试。
- [x] 添加删除后 project、agent session、sandbox binding、sandbox runtime config 均被清理的失败测试。
- [x] 添加 cleanup 失败时保留 project 和 sandbox binding metadata 的失败测试。
- [x] 添加删除不存在项目时返回统一 `PROJECT_NOT_FOUND` 的失败测试。

### Task 2: Sandbox Cleanup Abstraction

- [x] 扩展 `SandboxGateway`，增加 `deletePersistentStorage(SandboxPersistentStorage storage)`。
- [x] 在 fake sandbox/core 中实现 `local_path` 目录递归删除。
- [x] 限制 fake cleanup 只处理明确绑定的 `local_path`，对 `pvc` 等其他 kind 返回 unsupported。
- [x] 在 OpenSandbox gateway 中用官方 SDK `sandbox.kill()` 删除 runtime。
- [x] 在 OpenSandbox gateway 中明确 PVC 独立删除 unsupported，不手写 HTTP/K8s/PVC 调用。
- [x] 为 fake cleanup 和 OpenSandbox PVC unsupported 行为补单元测试。

### Task 3: Project Deletion API

- [x] 在 `ProjectService`、`ProjectBizService` 和 `ProjectController` 增加删除项目接口。
- [x] 在 `ProjectServiceImpl` 中实现 `runtime -> storage -> DB` 删除编排。
- [x] 删除 `vw_sandbox_runtime_configs`、`vw_sandbox_bindings`、`vw_agent_sessions`、`vw_projects` 中与项目相关的记录。
- [x] 确保 missing project 返回统一 not found。
- [x] 确保 runtime 已缺失时可幂等继续。
- [x] 确保 storage cleanup 失败时保留 metadata，避免遗留不可追踪 PVC。

### Task 4: Web Deletion Entry

- [x] 在 control-plane client 增加 `deleteProject(projectId)`。
- [x] 在项目卡片增加删除图标按钮。
- [x] 增加删除确认弹窗，避免误触。
- [x] 删除成功后刷新项目列表并显示成功提示。
- [x] 删除失败时保留项目并展示错误。
- [x] 补 Web 组件交互测试。

### Task 5: 回归兼容

- [x] 修复 `ProjectWorkspacePage` 对 runtime stream mock / 初始状态的兼容，避免 `state` 或 `history` 暂缺时页面崩溃。
- [x] 保留旧测试中顶层 `changedFiles` mock 的兼容路径。

### Task 6: Verification

- [x] 运行 control-plane 全量测试：`bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test`。
- [x] 运行 Web 全量测试：`pnpm --dir apps/web test`。
- [x] 运行 Web 类型检查：`pnpm --dir apps/web typecheck`。
- [x] 运行 OpenSpec 严格校验：`openspec validate delete-project-cleans-persistence --strict --no-interactive`。
- [x] 汇总剩余风险：K8s PVC 不会随 sandbox 删除自动删除；当前只能返回 unsupported 并保留 metadata。

### Task 7: 仍需执行的治理门禁

- [x] 运行或等价执行 `gstack/autoplan`，确认 OpenSpec 产物和实现计划没有遗漏。
- [x] 运行或等价执行 `gstack/review`，审查 diff、风险、测试缺口和安全边界。
- [x] 执行 `gstack-browse` 自动浏览器验收，覆盖项目列表、删除确认弹窗、删除成功刷新、删除失败保留项目。
- [ ] 如需发布，进入 `gstack/ship`，不要绕过唯一发布出口。

## Governance Gate Records

### gstack/autoplan

- 阶段：gstack-autoplan
- 入口：读取 `/Users/yangyongxiang/.gstack/repos/gstack/.agents/skills/gstack-autoplan/SKILL.md`；由于当前 Codex 工具环境没有可用 AskUserQuestion 变体，且本会话未授权启动子代理，完整 `/autoplan` 双模型流水线不可原样执行；按本 plan 中“运行或等价执行”的门禁要求执行等价审查。
- 产物：检查 `proposal.md`、`design.md`、delta `spec.md`、本 `tasks.md`，并抽查实现文件 `ProjectServiceImpl.java`、`FakeSandboxGateway.java`、`AbstractOpenSandboxGateway.java`、`project-card-grid.tsx` 及相关测试。
- 结果：通过。OpenSpec 目标、非目标、删除顺序、PVC unsupported 语义和测试计划与实现方向一致；无需回退修改需求或设计。剩余风险进入后续门禁：`gstack/review` 重点审查 fake `local_path` 删除路径安全边界、cleanup 失败 metadata 保留语义、前端失败 toast 覆盖；`gstack-browse` 覆盖真实页面删除交互。

### gstack/review

- 阶段：gstack-review
- 入口：读取 `/Users/yangyongxiang/.gstack/repos/gstack/.agents/skills/gstack-review/SKILL.md`；该安装目录缺少 skill 引用的 `checklist.md`，因此无法原样执行完整 `/review` checklist，按本 plan 中“运行或等价执行”的门禁要求执行等价 diff review。
- 产物：对比 base `origin/codex/local-k8s-aliyun-deploy`，审查项目删除后端编排、fake storage cleanup、OpenSandbox PVC unsupported、前端删除入口、测试覆盖和 scope drift。
- 发现并修复：fake `local_path` 删除只校验绝对路径和路径段数，未限制在项目 workspace root 下。已在 `ProjectServiceImpl` 增加 `defaultWorkspaceRoot` 边界校验，禁止删除 root 本身或 root 外路径；新增 `ProjectControllerTest.refusesToDeleteLocalPathOutsideWorkspaceRoot` 覆盖污染 binding 不删除外部目录且保留 metadata。
- 验证：`bash ./deploy/local-fake/with-env.sh control-plane mvn -f apps/control-plane/pom.xml test` 通过，34 个测试；`pnpm --dir apps/web test -- project-card-grid.test.tsx` 通过，Vitest 实际运行 29 个文件、110 个测试。
- 结果：通过。剩余未执行门禁为 `gstack-browse` 浏览器验收；`gstack/ship` 仅在需要发布时执行。

### gstack-browse

- 阶段：QA / Browser Acceptance
- 入口：读取 `/Users/yangyongxiang/.gstack/repos/gstack/.agents/skills/gstack-browse/SKILL.md`，使用 `/Users/yangyongxiang/.gstack/repos/gstack/browse/dist/browse` 操作页面。
- 环境：先发现现有 `http://127.0.0.1:5173` 页面仍连到旧 `8080` 服务，真实 DELETE 返回 `500 Request method 'DELETE' is not supported`，因此改用隔离端口启动本次代码：control-plane `18081`、Web `5176`。由于隔离 Web 直连后端会触发浏览器 CORS，验收时使用本地临时 CORS 转发 `18082 -> 18081`，不修改业务代码、不占用用户已有 `5173/8080`。
- 产物：创建测试项目 `Browse 删除验收 5176 164328`；截图 `/tmp/vibe-work-delete-5176-created.png`、`/tmp/vibe-work-delete-failure-retained-5176.png`、`/tmp/vibe-work-delete-success-5176.png`。
- 验收结果：删除确认弹窗可见；模拟 DELETE 失败时 toast 显示 `BROWSE_FORCED_DELETE_FAILURE` 且项目仍保留；恢复真实 DELETE 后项目从列表消失并显示 `项目已删除`；`gstack-browse console --errors` 显示无 console errors。
- 清理：删除本次测试项目，并清理前一次旧端口失败留下的 `Browse 删除验收 163400` 测试项目。
- 结果：通过。剩余未执行门禁为 `gstack/ship`；根据 `development-workflow-governance` 自动推进规则，`ship` 涉及提交、推送或 PR，不自动执行，等待用户明确要求。
