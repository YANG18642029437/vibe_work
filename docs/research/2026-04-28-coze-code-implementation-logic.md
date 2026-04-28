# Coze Code 实现逻辑反推

日期：2026-04-28

## 背景

本记录用于沉淀对 `https://code.coze.cn` 的二次探索结果，重点不再是产品工作流体验，而是从页面行为、运行日志、前端静态包和项目容器终端中反推 Coze Code 的实现逻辑。

本次观察基于一个已有网页应用项目。探索过程中只做读取、页面切换、只读终端命令和前端静态资源分析，没有触发新建项目、开始部署、回滚版本、删除、授权绑定或修改文件等会改变项目状态的操作。

## 观察结论摘要

Coze Code 可以理解为一个由 Web IDE、云端控制面、项目仓库、沙箱运行环境、预览代理和部署平台组合成的一体化开发系统。

它的核心不是“浏览器里直接跑代码”，而是：

```text
浏览器工作台
  -> Coze Code 控制面 API
    -> 项目元数据 / 对话历史 / 版本记录
    -> sandbox / devbox 执行环境
      -> /workspace/projects 项目目录
      -> shell / 文件系统 / dev server
    -> preview / browser proxy
    -> deploy / runtime log / metrics
```

对 `vibe_work` 最有价值的启发是：第一阶段不需要复刻完整 Web IDE，但应该优先跑通“控制面创建 sandbox、sandbox 内 runtime-agent 提供文件和命令能力、控制面读取日志和销毁环境”的闭环。这正好对应 Coze Code 背后的最小内核。

## 入口对象模型

项目列表页展示出 Coze Code 的一级对象边界：

- `workspace`：URL 里存在 `/w/<workspace_id>/projects`，项目列表按工作区组织。
- `project`：项目有名称、描述、类型、状态、最近编辑时间、图标和所有者。
- `project type`：可见类型包括网页应用、移动应用、智能体、工作流、技能、个人助理等。
- `integration`：左侧存在集成管理，前端包也包含 GitHub / repository integration 相关 API。
- `resource`：资源库入口与 marketplace / product / skill API 有联系。
- `task`：任务中心对应 `entity_task`、`draft_project` 等智能体任务 API。
- `evaluation`：评测管理是独立入口，但本次没有深入。

项目卡片不是普通 `<a>` 链接，而是 SPA 内部路由事件。通过项目图标 URL 可以反推出项目 ID，并可直接进入 `/p/<project_id>` 工作台。

## 工作台布局

进入项目后，页面分为几个主要区域：

- 左侧：AI 对话历史、思考过程、文件读写记录、执行命令记录、版本记录和回到版本入口。
- 顶部：项目名、同步/历史/目录等工具按钮、预览 Tab、部署 Tab、新标签页入口。
- 右侧上部：预览 iframe 或部署配置页面。
- 右侧下部：终端、控制台、输出三个运行视图。
- 底部状态：空间容量，例如本次观察到 `1.1GB / 3.0GB`。

这说明 Coze Code 把 AI 操作、代码文件、运行终端、预览和部署统一放在同一个项目会话里，而不是把 AI 对话和 IDE 分成两个系统。

## 沙箱初始化逻辑

进入项目后，页面显示了沙箱初始化过程：

```text
正在初始化云端沙箱
认证通过
正在分配虚拟资源
vCPU: 4 核 | 内存: 8192 MB | GPU: N/A
正在配置安全网络策略
正在拉取运行环境：coze-code:1.0.0
正在挂载工作区卷 /workspace/projects
正在启动沙箱代理
沙箱环境准备就绪
```

这组日志说明它的开发态 runtime 至少包含以下阶段：

1. 鉴权：为当前用户和项目生成或校验访问令牌。
2. 资源分配：创建或唤醒一套 devbox / sandbox 资源。
3. 网络策略：配置隔离网络和代理访问路径。
4. 镜像准备：拉取 `coze-code:1.0.0` 运行环境。
5. 工作区挂载：将项目代码挂载到 `/workspace/projects`。
6. 沙箱代理启动：建立浏览器、终端、文件操作和预览代理。

前端静态包里可以看到 `InitSandbox` 对应 API：

```text
POST /api/ideserver_api/sandbox/init_sandbox
```

同时还存在：

```text
GET  /api/ideserver_api/sandbox/project_status
POST /api/ideserver_api/repository/proxy_sandbox_message
POST /api/ideserver_api/sandbox/file/upload
GET  /api/ideserver_api/sandbox/file/get_url
POST /api/ideserver_api/sandbox/file/convert
```

这些接口组合起来，基本对应“控制面初始化 sandbox、查询状态、代理 sandbox 消息、上传/读取文件”的能力。

## 沙箱消息协议

前端包中存在一组明显的 sandbox / repository / shell 消息枚举：

```text
sandbox.broadcast
sandbox.ping
sandbox.project_status
sandbox.project_status_notify
sandbox.version
shell.create
shell.input
shell.output
shell.resize
shell.execute
shell.close
shell.exited
repo_version.commit.file.read
repo_version.commit.file.diff
repo_version.commit.list
repo_version.commit.retrieve
repo_version.commit.search
repo_version.commit.status
repo_version.commit.stage
repo_version.commit.restore
repo_version.commit.version.latest
repo_version.remote.pull
repo_version.remote.push
web.start_server
web.is_server_start
test.run
test.validate
```

这说明 Coze Code 的浏览器工作台并不是直接调用容器命令，而是通过一个控制面代理接口将结构化消息送到 sandbox，再由 sandbox 内部服务或代理执行。

对应到 `vibe_work`，第一版 runtime-agent 可以先实现其中最小子集：

```text
files.read
files.write
files.list
shell.execute
shell.output/logs
sandbox.status
sandbox.destroy
```

不需要一开始就做完整 Git、测试、Web 预览、远程仓库同步和多 Tab 协同。

## 项目目录与运行入口

底部终端显示当前目录是：

```text
/workspace/projects
```

`.coze` 文件声明了开发态入口：

```toml
[dev]
build = [ "bash", "./scripts/prepare.sh" ]
run = [ "bash", "./scripts/dev.sh" ]
```

终端只读验证显示开发脚本里有这些关键逻辑：

```text
PORT=5000
DEPLOY_RUN_PORT=5000
Clearing port 5000 before start.
Starting HTTP service on port 5000 for dev...
PORT=$PORT pnpm tsx watch src/server.ts
```

部署脚本里有这些关键逻辑：

```text
PORT=5000
DEPLOY_RUN_PORT="${DEPLOY_RUN_PORT:-$PORT}"
PORT=${DEPLOY_RUN_PORT} node dist/server.js
```

`src/server.ts` 里存在：

```text
createServer
process.env.HOSTNAME || 'localhost'
process.env.PORT || '5000'
server.listen(port)
```

因此可以推断：

- 开发态：`prepare.sh` 安装或准备依赖，`dev.sh` 清理端口并以 watch 模式启动服务。
- 生产态：平台构建后执行 `start.sh`，通过 `DEPLOY_RUN_PORT` 注入运行端口。
- 应用自身监听容器内 `localhost:5000`。
- 平台侧再将外部访问入口映射到页面展示的域名或 `0.0.0.0:80`。

## 预览实现

工作台右侧预览区域加载当前项目应用。预览页地址栏显示 `/`，但实际由平台嵌入 iframe 或代理承载。

本次项目启动日志里可以看到：

```text
GET / 200
GET /api/categories 200
GET /api/data?pageSize=5 200
```

说明预览不是静态截图，而是实时访问 sandbox 内正在运行的 HTTP 服务。

前端包还出现了 VNC / browser proxy 逻辑：

```text
wss://.../ws/devbox/<project_id>/ws/proxy/browser/websockify
VNC 连接不稳定，请稍后重试
沙箱环境未就绪
请确保项目已部署到 OpenClaw 沙箱环境，部署后即可查看实时浏览器
```

这表示 Coze Code 至少有两类预览/浏览器能力：

- 常规 Web 应用预览：通过 iframe / HTTP proxy 访问项目服务。
- 浏览器画面预览：通过 VNC / websockify 连接 devbox 内浏览器或远端桌面能力。

`vibe_work` 第一版可以只做 HTTP 端口转发或 runtime-agent 日志回传，不需要立即实现 VNC。

## AI 操作与版本记录

左侧对话历史显示 AI 操作被记录为结构化步骤：

- 阅读文件：例如 `/workspace/projects/src/app/api/chat/route.ts`。
- 编辑文件：例如 `/workspace/projects/src/app/api/data/route.ts`。
- 搜索文件内容：例如 `title.*=.*body`。
- 测试代码。
- 执行命令：例如重启 `coze dev`，再 `curl` 探活。
- 形成版本：例如 `feat: 限制只返回向量搜索第一条结果`。
- 回到该版本。
- 查看修改记录。

前端包里也存在版本相关接口和消息：

```text
POST /api/ideserver_api/repository/create_commit
POST /api/ideserver_api/repository/restore
repo_version.commit.file.read
repo_version.commit.file.diff
repo_version.commit.list
repo_version.commit.retrieve
repo_version.commit.search
repo_version.commit.status
repo_version.commit.restore
repo_version.commit.version.latest
```

这说明 Coze Code 把 AI 每次工作沉淀为“对话记录 + 文件变更 + 命令执行 + commit / version”的组合，而不是只保存聊天文本。

对 `vibe_work` 的启发是：runtime-agent 的 API 只负责执行，控制面还需要逐步引入一个任务账本，记录每次文件写入、命令执行、日志和结果摘要。否则后续无法做版本回放、审计和回滚。

## 部署实现

部署 Tab 提供总览、日志、分析、域名四个页签。

总览页可见配置：

```text
部署版本：e2f30e771e
部署域名：p2369cyxfs.coze.site
可见性：公开部署
数据库：可选择同步数据表
生产环境变量：查看详情 / 新建变量
部署类型：动态应用
服务器资源：CPU 1，RAM 2 GiB
构建指令：bash ./scripts/build.sh
运行指令：bash ./scripts/start.sh
端口配置：0.0.0.0:80
开始部署
```

日志页可见生产运行日志：

```text
[FaaS System] starting user function at port 5000
[FaaS System] run user command: bash ./scripts/start.sh
Starting HTTP service on port 5000 for deploy...
> Server listening at http://localhost:5000 as PROD
[FaaS System] Received signal "terminated", shutting down...
[FaaS System] Stopping function...
```

前端包中部署相关 API 包括：

```text
GET  /api/coding/deployment/deploy_config/get
POST /api/coding/deployment/deploy_history/create
GET  /api/coding/deployment/deploy_history/list
GET  /api/coding/deployment/deploy_history/get
GET  /api/coding/deployment/deploy_history/get_online
GET  /api/coding/deployment/deploy_history/log
POST /api/coding/deployment/deploy_history/cancel
POST /api/coding/deployment/deploy_history/rollback
GET  /api/coding/deployment/runtime_log/search
POST /api/coding/deployment/traces/list
POST /api/coding/deployment/traces/download
GET  /api/coding/deployment/metrics/get
POST /api/coding/deployment/domain_related/create
POST /api/coding/deployment/domain_related/update
POST /api/coding/deployment/domain_related/delete
```

这说明 Coze Code 的部署能力是独立于开发 sandbox 的另一套生产运行层。开发态负责快速迭代，部署态负责构建、启动、域名、日志、指标和回滚。

## WebUI 分享与外部访问

前端包里存在一个独立 Web SDK：

```text
https://sdk.coze.site
PROJECT_INFO_LOADED
TOKEN_EXPIRED
TOKEN_INVALID
NETWORK_ERROR
INIT { projectId, token, theme, unauthorizedDescription }
```

它通过 iframe + postMessage 初始化，并通过 `ImpersonateCozeUser` 获取访问 token：

```text
POST /api/permission_api/coze_web_app/impersonate_coze_user
```

页面文案还包含：

```text
当前项目尚未开启 WebUI 分享，请通知项目创建者，前往项目右上角“分享设置”-“分享产物”，开启 WebUI 分享
```

因此可以推断 Coze Code 的项目产物分享不是简单公开 URL，而是通过项目分享设置、短期 token、iframe SDK 和权限控制共同完成。

`vibe_work` 第一阶段可以暂不做分享能力；后续如果要做 Web UI 外部访问，应独立设计 share token，不要复用控制面管理员权限。

## 数据与环境变量

部署页区分开发态和生产态环境变量，并提供“查看详情 / 新建变量 / 同步至生产环境”。这说明平台至少有两类环境：

- sandbox / dev：用于开发、预览、AI 执行命令。
- production / deploy：用于线上服务运行。

数据库同步也是部署流程的一部分：可以选择同步数据表结构和数据。

对 `vibe_work` 来说，MVP 阶段不应该引入数据库同步，但可以提前保留这条边界：sandbox 内运行环境变量来自控制面配置，不硬编码到仓库；生产部署如果后续引入，应与 sandbox 生命周期分离。

## 前端应用结构线索

从 HTML 和 JS 包可以观察到：

- 静态应用名称路径包含 `coze-coding`。
- 入口 HTML 只包含 `<div id="root"></div>`，主体是 React SPA。
- 使用 axios、React、router、feature gate、Slardar 监控、SDK Glue。
- feature gate 请求包含 `workspace_name: CozeCoding` 和 `scm: coze/coding/app`。
- 安全 SDK Glue 对 `/api` 和 `/models` 请求做保护或监控。

这说明 Coze Code 前端是一个独立 SPA，通过大量后端 API 与 Coze / 火山 / sandbox / deployment 系统集成。

## 项目外创建流程（`code.coze.cn/home`）

从项目页进入创建入口有两条等价路径：

- 顶部导航 `新建项目`。
- 项目列表操作区 `新增项目`。

两者都会跳转到：

```text
https://code.coze.cn/home
```

在 `home` 页可以看到的创建工作台结构：

- 类型切换：`网页应用`、`移动应用`、`小程序`、`智能体`、`工作流`、`技能`。
- 中心输入区：自然语言输入 + 上传文件（页面文案为“释放鼠标 上传文件”）。
- 辅助配置：技能数量按钮（如 `技能 14/18`）、模式选择（如 `自动`）。
- 案例区：官方案例卡片，提供 `查看详情` 与 `创建副本/免费复制` 等动作。
- 兼容入口：`回到旧版`。

从 `coze-coding` 前端包可提取到与“创建/复制项目”直接相关的控制面接口：

```text
POST /api/ideserver_api/project/create_vibe_project
POST /api/ideserver_api/project/copy_vibe_project
POST /api/ideserver_api/project/import_project
POST /api/ideserver_api/project/upload_file
POST /api/ideserver_api/project/get_vibe_project_cases
POST /api/ideserver_api/project/refresh_vibe_project_cases
POST /api/ideserver_api/project/get_user_query_for_create
POST /api/ideserver_api/project/upsert_copy_type
GET  /api/ideserver_api/project/get_user_project_num
```

这说明 `home` 页并不是纯展示页，而是“项目创建编排层”：同时承载自然语言创建、案例复制、文件引导输入和用户配额/限制校验。

## 社区生态（`coze.cn`）

在 `code.coze.cn` 左侧 `社区` 菜单可见三类外部入口：

- `插件市场`
- `模板市场`
- `作品社区`

对应主站路由分别是：

```text
https://www.coze.cn/store/plugin?cate_type=recommend&cate_value=recommend
https://www.coze.cn/template
https://www.coze.cn/store/agent?cate_type=recommend
```

### 插件商店（`/store/plugin`）

可见结构：

- 页头：搜索框、`MCP 配置`、`上架插件`。
- 分类：推荐、智能硬件、新闻阅读、便利生活、图像、实用工具、网页搜索等。
- 列表：官方/付费/免费标签、调用量、成功率、耗时、收藏等指标。

从页面 chunk 可见该页主要依赖：

```text
PublicGetProductList
PublicGetProductCategoryList
PublicGetCurrentTopicList
PublicAddPublicProductToEnterpriseStore
```

### 模板商店（`/template`）

可见结构：

- 搜索框 + `购买记录`。
- `模板专题`（如智能硬件、客服、视频生成专题）。
- 业务分类 Tab（如全部、营销创作、信息处理、聊天陪伴等）。
- 模板卡动作：`免费复制` / `复制`。

模板专题路由在页面内可见：

```text
/template/realtime-topic
/template/customer-service
/template/video-gen
/template/income
/template/purchase-history
```

页面逻辑线索：

```text
PublicGetProductList
PublicGetProductCategoryList
PublicCheckUserInTemplateWhiteList
```

### 作品社区（`/store/agent`）

可见结构：

- 搜索框 + `上架智能体`。
- Tab：推荐、最新、效率工具、商业服务、文本创作、学习教育、代码助手等。
- 卡片：作品介绍、作者、热度/互动数据、立即试用。

点击 `上架智能体` 会弹出选择弹窗（“选择已发布的智能体”），包含：

- 空间选择（如个人空间）。
- 已发布智能体列表。

这说明社区分发链路是“先发布智能体/产物，再进入上架流程”，而非在社区页直接从零创建。

## 社区路由与 API 线索

`coze.cn` 主应用路由清单中可以看到与社区分发相关的页面族：

```text
store/plugin/page
store/plugin/(product_id)/page
store/agent/page
store/agent/(product_id)/page
store/project.(product_id)/page
template/page
template/project/(product_id)/page
template/workflow/(id)/page
```

`coze-coding` 共享包中还包含一组 marketplace 能力接口（节选）：

```text
/api/marketplace/product/list
/api/marketplace/product/detail
/api/marketplace/product/category/list
/api/marketplace/product/favorite
/api/marketplace/product/share/create
/api/marketplace/product/topic/get_current
/api/marketplace/product/listing
/api/marketplace/product/unlisting
```

这表明 Coze 的“开发平台（code）”与“分发平台（store/template/community）”在产品上分区，但在能力层共享同一套 marketplace 域模型与接口族。

## 与 vibe_work MVP 的映射

Coze Code 能力可以拆成三层：

```text
产品工作台层
  AI 对话、文件树、编辑器、预览、部署页、版本记录、分享设置

控制面层
  项目元数据、沙箱调度、消息代理、版本服务、部署服务、域名、日志、指标、权限

执行层
  devbox / sandbox、/workspace/projects、shell、文件系统、dev server、构建脚本、运行脚本
```

`vibe_work` 第一阶段只需要实现控制面层和执行层之间的最小闭环：

```text
control-plane
  -> create sandbox Pod
  -> wait runtime-agent ready
  -> write/read/list files
  -> exec shell command
  -> read logs
  -> delete sandbox Pod
```

建议暂不做：

- 完整 Web IDE。
- 分享产物。
- VNC 浏览器代理。
- 生产部署系统。
- 域名和证书。
- 数据库同步。
- GitHub 集成。
- marketplace / skill 商店。

但可以在 API 命名和数据模型上预留：

- `sandbox.status`
- `sandbox.exec`
- `sandbox.logs`
- `file.read/write/list`
- `task.events`
- `artifact.preview_url`
- `version.commit_id`

## 反推架构图

```text
用户浏览器
  -> Coze Code React SPA
    -> ideserver_api/project
      -> 项目元数据 / 项目列表 / 类型 / 分享设置
    -> ideserver_api/sandbox
      -> init_sandbox / project_status / file upload / file url
    -> repository/proxy_sandbox_message
      -> shell.create / shell.input / shell.output
      -> repo_version.*
      -> web.start_server / test.run
    -> deployment API
      -> deploy_config / deploy_history / runtime_log / traces / metrics / domain
    -> sdk.coze.site iframe
      -> WebUI 分享 / token / postMessage

sandbox / devbox
  -> /workspace/projects
  -> .coze
  -> scripts/prepare.sh
  -> scripts/dev.sh
  -> src/server.ts
  -> localhost:5000

production runtime
  -> build.sh
  -> start.sh
  -> node dist/server.js
  -> FaaS System logs
  -> *.coze.site domain
```

## 对本项目下一步的具体建议

1. `runtime-agent` API 命名可以直接对齐 Coze 的最小可验证能力：`/healthz`、`/files/*`、`/exec`、`/logs`。
2. `control-plane` 内部事件可以使用类似 `sandbox.project_status`、`shell.execute`、`shell.output` 的事件名，便于后续扩展 WebSocket 或 SSE。
3. sandbox 工作目录固定为 `/workspace/projects`，让 AI、终端和文件接口共享上下文。
4. 第一版先不做部署层，但可以把 `buildCommand`、`runCommand`、`port` 放入 sandbox spec，为后续 preview/deploy 铺路。
5. 日志要作为一等能力，不只返回命令 stdout，还要保留按时间查询的 sandbox 日志。
6. 文件操作和命令执行必须通过 runtime-agent，不允许 control-plane 直接 `kubectl exec` 进容器执行业务命令。

## 验证用关键词

后续如需再次验证 Coze Code 的实现逻辑，可以从前端包或页面中 grep 这些关键词：

```text
/api/ideserver_api/sandbox/init_sandbox
/api/ideserver_api/repository/proxy_sandbox_message
sandbox.project_status
shell.execute
shell.output
repo_version.commit.file.read
/api/ideserver_api/repository/create_commit
/api/coding/deployment/deploy_history/create
/api/coding/deployment/runtime_log/search
/ws/devbox/<project_id>/ws/proxy/browser/websockify
/workspace/projects
scripts/dev.sh
scripts/start.sh
DEPLOY_RUN_PORT
```
