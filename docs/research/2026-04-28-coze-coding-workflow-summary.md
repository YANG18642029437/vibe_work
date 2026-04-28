# Coze Coding 工作流程体验总结

日期：2026-04-28

## 背景

本记录用于沉淀对 Coze Coding 项目工作台的实际体验结果，作为 `vibe_work` 后续实现“云端 AI Agent + 容器 Runtime Agent + K8s Sandbox 执行层”的产品和架构参考。

本次体验目标不是复刻 Coze Coding，而是观察它如何把项目管理、AI 对话、文件编辑、容器终端、预览和部署组织成一个连续工作流。

## 入口与项目管理

Coze Coding 的工作区入口是项目列表页：

- 左侧提供项目管理、集成管理、资源库、任务中心、API & SDK、评测管理等导航。
- 顶部提供搜索、新增文件夹、新增项目、高级筛选。
- 项目以卡片形式展示，包含项目名称、类型、描述、头像、最近编辑时间。
- 新建项目入口走自然语言创建页，同时支持网页应用、移动应用、小程序、智能体、工作流、技能等类型。
- 导入项目入口支持 `GitHub 导入` 和 `本地上传`。

这个入口体现的是“项目资产管理 + Vibe Coding 创建入口”的组合，而不只是一个聊天页面。

## 项目工作台结构

进入具体项目后，页面变成 IDE 式工作台：

- 左侧：AI 对话、历史操作、思考过程、文件读写记录、版本回退入口。
- 中间：项目文件树，根目录显示为 `Projects`。
- 右侧：文件编辑器、多标签页、预览页、部署页。
- 底部：终端、控制台、输出，以及空间容量显示。
- 顶部：项目名、刷新/回退/打开目录等工具按钮，以及部署按钮。

实际项目中能看到 `README.md`、`package.json`、`src/`、`public/`、`.coze`、`.npmrc`、`pnpm-lock.yaml` 等文件，说明它不是纯配置式应用，而是一个真实代码工程。

## 容器工作区验证

在内置终端执行：

```bash
pwd
ls
```

终端返回当前目录为：

```text
/workspace/projects
```

并能列出项目文件，例如：

```text
AGENTS.md
README.md
components.json
next.config.ts
node_modules
package.json
pnpm-lock.yaml
public
scripts
src
tsconfig.json
```

这说明项目编辑、命令执行、预览编译都发生在后端容器工作区内。Web 页面本身是控制台，真正的 runtime 在容器中。

## 编辑与持续开发流程

持续编辑一个项目时，用户可以走两条路径：

1. 通过 AI 对话提出改动要求。
2. 直接在文件树中打开文件，像 Web IDE 一样手动编辑。

观察到的 AI 对话历史中包含：

- 读取文件：`/workspace/projects/src/app/api/chat/route.ts`
- 编辑文件：`/workspace/projects/src/app/api/chat/route.ts`
- 测试代码
- 生成变更说明
- 形成版本记录，例如 `e2f30e7 feat: 限制只返回向量搜索第一条结果`

这说明它的核心不是“一次性生成项目”，而是把 AI 操作、文件修改、测试和版本记录串成长期可继续的开发流。

## 预览流程

预览页会在右侧 iframe 中加载应用，例如本次体验的 `数据助手网站` 能直接看到：

- 首页标题：`数据助手`
- 功能入口：添加数据、智能对话、搜索数据、导出数据
- 数据统计：数据总量、分类数量
- 分类入口：工作、生活
- 最近记录列表
- 底部导航：首页、添加、对话、数据、设置

预览地址使用 `*.dev.coze.site` 的临时域名，表明开发态预览与项目工作台解耦，由后端 runtime 或 preview service 承载。

## 部署流程

部署页包含：

- 总览
- 日志
- 分析
- 域名

总览页能看到生产环境部署历史和生产地址，例如：

```text
https://p2369cyxfs.coze.site
```

部署日志页能看到运行记录，包括：

- 启动用户函数
- 启动 HTTP service
- 监听 `5000` 端口
- 停止服务
- 系统信号

这说明部署不是简单静态发布，而是把应用构建为可运行服务，并由平台管理生产运行记录。

## 工作流抽象

从体验结果看，Coze Coding 的完整工作流可以抽象为：

```text
项目列表 / 导入 / 新建
  -> 进入项目工作台
  -> AI 对话或手动编辑文件
  -> 容器终端执行命令
  -> 预览环境实时验证
  -> 部署到生产环境
  -> 查看日志、分析和域名
  -> 回到项目继续迭代
```

对应到系统结构，大致可以理解为：

```text
Web IDE / Chat UI
  -> 云端控制面
    -> 项目文件系统
    -> 容器 runtime
      -> /workspace/projects
      -> dev server / build / test
    -> preview service
    -> deploy service
```

## 对 vibe_work 的启发

`vibe_work` 第一阶段不需要完整复刻 Coze Coding 的 Web IDE，但应该保留它的关键设计启发：

- 项目不是一次性任务，而是可长期继续编辑的 workspace。
- AI 对话必须能落到具体文件读写、命令执行和变更记录。
- runtime 需要暴露受控 API，让控制面能写文件、读文件、执行命令、拿日志。
- preview / deploy 是 sandbox 执行层之上的产品能力，第一版可以先用命令和端口转发模拟。
- 工作区应有明确路径，例如 `/workspace/projects`，便于 Agent、终端和文件树共享上下文。
- 部署日志和执行日志要成为一等能力，不能只返回一次命令结果。

## 与 Gas Town 的差异

Gas Town 更像“多 Agent 工作空间与任务调度控制中心”，强调 session、crew、convo、work、hooks、escalation、activity 等协作对象。

Coze Coding 更像“一体化 AI 编程工作台”，强调项目、文件树、AI 对话、容器终端、预览和部署。

`vibe_work` 可以借鉴两者：

- 从 Gas Town 借鉴任务账本、长期工作空间、多 agent 编排。
- 从 Coze Coding 借鉴 Web IDE、容器工作区、预览部署闭环。
- 第一版先实现 Coze Coding 背后的最小 runtime 链路，再逐步加入 Gas Town 式任务管理对象。

## 当前结论

Coze Coding 验证了一个重要方向：用户不应该只面对命令行，也不应该只面对聊天框。更合理的体验是：

```text
AI 对话 + 文件树 + 代码编辑器 + 容器终端 + 实时预览 + 部署日志
```

对 `vibe_work` 来说，当前最小可行目标仍然是先跑通 K8s sandbox 与 runtime-agent，但产品形态上可以预留 Web 工作台方向，最终让本地系统成为一个管理所有 coding workspace 的控制中心。
