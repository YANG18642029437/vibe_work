# Coze 项目工作台体验总结

日期：2026-04-29

## 背景

本次总结记录对 Coze Code 项目内部工作台的再次体验结果，用于纠正 `vibe_work` 前端产品方向：当前产品不能继续以“任务式面板”为主入口，而应转向 Coze 式“项目工作台 + 对话式编程”。

本次观察路径：

```text
https://code.coze.cn/home
  -> 项目管理
  -> 项目卡片
  -> https://code.coze.cn/p/7629884837528125478
```

其中项目卡片真实入口可直接拼接为：

```text
https://code.coze.cn/p/{projectId}
```

本次观察项目为 `数据助手网站`，项目页 URL 为：

```text
https://code.coze.cn/p/7629884837528125478
```

## 核心结论

Coze 项目内部不是“任务详情页”，而是一个长期可继续的对话式编程工作台。

主体验由三部分构成：

```text
左侧：AI 对话流 + 固定输入框
中间：项目文件树
右侧：预览 / README / 部署 / 终端 / 控制台 / 输出
```

用户在项目内不是先创建 task，再进入 task 面板执行；而是在项目上下文里直接对话，AI 在对话中读取文件、分析代码、给出修改方案、展示代码片段、给出验证命令，并与文件树、预览、部署和终端同屏联动。

## 入口行为

Coze 的项目列表页仍然承担资产管理职责：

- 左侧导航包含 `新建项目`、`导入项目`、`项目管理`、`集成管理`、`资源库`、`任务中心`、`API & SDK`、`评测管理`。
- `项目管理` 页面展示项目卡片、搜索、筛选、新增文件夹、新增项目。
- `新增项目` 会回到 `/home` 的自然语言创建入口。
- 项目卡片进入独立项目页，实际路由形态是 `/p/{projectId}`。

对 `vibe_work` 的启发：

- 项目列表可以保留卡片、搜索和筛选。
- 点击项目后必须进入独立项目工作台路由，例如 `/projects/:projectId/workspace`。
- 项目工作台不应继续嵌在项目列表页或任务中心里。

## 项目工作台布局

### 左侧：对话式编程主流程

左侧是用户感知最强的区域：

- 顶部显示项目名，例如 `数据助手网站`。
- 中间是连续对话历史。
- AI 回复包含 `思考过程`、读取文件记录、代码块、表格、验证命令和改动说明。
- 底部固定输入框，placeholder 为“欢迎使用扣子编程，可以在此输入你的要求。”
- 输入框旁包含 `+`、上下文/设置、`技能`、模型选择、语音输入和发送按钮。
- 模型选择项包含 `自动`、`Doubao Seed 2.0 Code`、`GLM 5`、`GLM 4.7`、`Kimi K2.5`、`MiniMax M2.7` 等。

对 `vibe_work` 的启发：

- 主要入口应是项目对话，而不是任务表单。
- 对话消息应支持多种事件类型：用户输入、AI 思考、读取文件、计划、命令、结果、代码片段、验证记录。
- `pi-agent` 规划结果应该以对话消息形式出现，而不是只出现在任务面板字段中。

### 中间：项目文件树

中间栏显示真实项目文件系统：

```text
Projects
  public
  scripts
  src
    app
    components
    hooks
    lib
    storage
    server.ts
  .coze
  AGENTS.md
  components.json
  package.json
  pnpm-lock.yaml
  README.md
  tsconfig.json
```

对 `vibe_work` 的启发：

- 文件树是项目上下文的一等能力。
- 文件视图不应该只是 task 运行后的结果区，而应常驻在项目工作台中。
- 后续 Java control-plane 和 runtime-agent 需要把 workspace 文件结构映射为稳定的项目级 API。

### 右侧：预览、部署与运行面板

右侧上半区包含多个页签：

- `预览`
- `README.md`
- `部署`
- `新标签页`

右侧下半区包含底部面板：

- `终端`
- `控制台`
- `输出`
- 空间容量显示，例如 `653MB / 3.0GB`

部署页不只是一个按钮，而是完整部署上下文：

- `总览`
- `日志`
- `分析`
- `用量管理`
- `域名`
- 当前生产环境状态
- 部署历史
- 部署链接
- CPU/RAM 规格
- 运维监控
- 更改部署配置

对 `vibe_work` 的启发：

- 预览、部署、终端、日志不应该分散在任务卡片中。
- 项目工作台应保留一个稳定的右侧结果区。
- 部署历史应该从 task 级能力逐步提升到 project 级能力。

## 与当前 vibe_work 的差距

当前 `apps/web` 已经具备项目创建、任务、AI 计划、执行、文件、预览、部署、日志等能力，但交互重心仍偏“任务式”：

```text
项目 -> 任务 -> 执行 -> 日志/预览/部署
```

Coze 的真实体验更接近：

```text
项目 -> 工作台 -> 对话驱动 -> 文件/预览/部署/终端联动
```

因此后续前端结构应从“任务详情页堆功能”调整为：

```text
项目列表页
  -> 项目工作台页
     -> 左侧对话
     -> 中间文件树
     -> 右侧预览/部署/终端
     -> 后台任务中心记录执行流水
```

## 后续实现建议

建议下一阶段新增或重构为以下前端路由：

```text
/projects
/projects/:projectId/workspace
/tasks
```

其中 `/projects/:projectId/workspace` 作为主体验页：

- 左侧 `ProjectConversationPanel`
- 中间 `ProjectFileExplorer`
- 右侧 `ProjectRuntimePanel`
- 底部或右侧内嵌 `Terminal / Console / Output`

建议后端逐步补齐 project 级 API：

- `GET /projects/:projectId/conversations`
- `POST /projects/:projectId/messages`
- `GET /projects/:projectId/files`
- `GET /projects/:projectId/files/content`
- `GET /projects/:projectId/runtime/status`
- `GET /projects/:projectId/deployments`
- `POST /projects/:projectId/deploy`

任务中心仍然保留，但定位调整为“执行流水和批量任务管理”，不再作为单个用户需求的主交互入口。

## 验证记录

本次验证方式：

- 使用 Browser Use 进入 `https://code.coze.cn/home`。
- 从 `项目管理` 观察项目卡片列表。
- 通过直接拼接项目链接进入 `https://code.coze.cn/p/7629884837528125478`。
- 观察项目工作台中的对话流、文件树、预览页签、部署页签、终端/控制台/输出面板。
- 打开部署页，确认其包含部署历史、生产环境状态、部署链接、CPU/RAM、运维监控和配置入口。
- 打开模型下拉，确认项目内对话输入框仍保留模型选择能力。

验证结论：

```text
Coze Code 的核心体验是项目内对话式编程工作台，而不是任务式执行页面。
```

## 本阶段不包含

- 未提交任何 Coze 页面表单。
- 未发送新的 Coze 对话消息。
- 未修改 Coze 项目内容。
- 未执行 Coze 项目内终端命令。
- 未对 `vibe_work` 代码实现做功能改动。

