# 用户前端工作台基础壳设计

日期：2026-04-28

## 背景

上一阶段已明确 `vibe_work` 的最终目标是“面向用户交互的 Coze Code 风格前后端产品 + 云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”，不能只停留在 Runtime Agent 或 control-plane API。当前 control-plane 已具备 Project / Task / Task run / Task logs API，因此本阶段要落地第一个用户可打开的前端工作台。

## 目标

1. 新增 `apps/web/` 前端应用，让用户能通过页面创建项目和初始任务。
2. 页面接入现有 control-plane API：`POST /projects`、`GET /projects`、`POST /projects/:id/tasks`、`GET /projects/:id/tasks`、`POST /tasks/:id/run-command`、`GET /tasks/:id/logs`。
3. 提供 Coze 风格最小工作台布局：项目列表、自然语言需求输入、任务状态、执行入口、日志区域、预览入口和部署入口。
4. 通过自动化测试、构建测试和本地浏览器验证证明页面主路径可用。

## 非目标

- 不做账号、组织、多租户、权限或计费。
- 不做完整 AI 模型调用；本阶段仍由用户或主监督 Agent 输入任务描述。
- 不实现真实云部署；部署入口先记录为页面入口和状态区域。
- 不新增复杂 UI 组件库；先使用 Vite + React + CSS 保持 MVP 可维护。

## 方案选择

### 方案 A：React + Vite 单页工作台

优点：符合当前 TypeScript monorepo，测试和构建成熟，便于后续接入状态管理和页面验证。缺点：需要新增前端依赖。

### 方案 B：纯 HTML + TypeScript

优点：依赖更少。缺点：交互状态、测试、后续扩展成本更高。

### 方案 C：把页面嵌入 control-plane

优点：单服务部署简单。缺点：会让 control-plane 混入前端资源管理，不利于后续前后端拆分。

本阶段采用方案 A：新增 `@vibe-work/web` workspace package，使用 React + Vite + Vitest。API 通过 `/api` 相对路径访问，Vite dev server 代理到本地 control-plane。

## 页面结构

```text
apps/web
  src/
    api.ts       # control-plane API client
    types.ts     # 前端共享类型
    App.tsx      # 工作台页面与交互状态
    App.test.tsx # 页面主路径测试
    api.test.ts  # API client 测试
    styles.css   # 工作台样式
```

## 用户主路径

1. 打开前端页面。
2. 在项目创建区选择应用类型、填写项目名称和自然语言需求。
3. 点击创建后，前端调用 `POST /projects` 创建 project，再调用 `POST /projects/:id/tasks` 创建初始 task。
4. 页面刷新项目列表并进入项目工作台。
5. 用户在任务区域输入命令，点击运行，前端调用 `POST /tasks/:id/run-command`。
6. 页面显示 task 状态、验证状态、stdout、stderr，并在 task 已绑定 sandbox 时读取 `GET /tasks/:id/logs`。
7. 预览和部署入口以状态面板保留，后续阶段接入真实 preview/deploy API。

## UI 原则

- 使用工作台式布局，不做营销 landing page。
- 信息密度适中，适合反复查看项目、任务和日志。
- 避免大面积装饰性渐变，使用克制的中性色、绿色执行状态和蓝色交互状态。
- 按钮和动作区使用 lucide 图标，减少冗余说明文字。
- 页面文案只呈现业务对象和状态，不写使用教程。

## 验证要求

1. 先写失败测试，再实现代码。
2. `pnpm --filter @vibe-work/web test` 通过。
3. `pnpm --filter @vibe-work/web build` 通过。
4. `pnpm --filter @vibe-work/control-plane test` 通过。
5. `pnpm --filter @vibe-work/control-plane build` 通过。
6. `PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH" go test ./...` 在 `apps/runtime-agent` 通过。
7. 启动 control-plane 和 web dev server，用 Browser Use 或等价方式验证页面能打开并完成创建项目主路径。

## 成功标准

1. `apps/web/` 可独立测试、构建和启动。
2. 用户能从页面创建 project 和初始 task。
3. 页面具备任务运行、日志、预览、部署的最小入口。
4. README、plan、summary 和 handover 均登记本阶段结果。
5. 阶段完成后 commit 并 push 当前分支。
