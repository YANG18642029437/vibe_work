# Workspace Editor Tool Tab 设计

日期：2026-05-20
状态：已实施
关联模块：`apps/web`

## 背景

工作台“新标签页”里的“编辑器”工具目前只把右侧区域切回默认预览页，用户点击后看不到明确的编辑器入口反馈。实际编辑能力已经由左侧文件列表 + 文件预览 tab 承担，因此需要一个轻量的编辑器工具 tab 作为引导页。

## 目标

1. 点击“新标签页”中的“编辑器”卡片后，右侧打开一个新的“编辑器” tab。
2. “编辑器” tab 展示提示：点击左侧文件列表中的文件进行预览和修改。
3. 用户点击左侧文件后继续打开具体文件 tab，复用现有预览、编辑和保存逻辑。
4. 编辑器工具不依赖 Skill，保持始终可用。
5. “编辑器” tab 是临时引导 tab；一旦用户离开该页面，切换到预览、文件或其它工具 tab，就自动删除这个 tab。

## 非目标

1. 不新增独立 Monaco 工作区或多文件编辑布局。
2. 不改变文件列表点击、文件 tab、保存 API 的现有行为。
3. 不引入新的后端接口。

## 设计

Web 新增 `EDITOR_TAB` 常量。`ProjectWorkspacePage` 增加 `editorTabOpen` 状态，并在 `openTool("editor")` 时打开编辑器 tab；点击具体文件时清空 `activeToolTab`，仍切换到文件 tab。切换到任何非编辑器 tab 时同步关闭 `editorTabOpen`，让编辑器 tab 只作为当前页的一次性引导入口存在。`RuntimePreviewPanel` 增加 editor tab 的标签和空态内容，内容只做引导，不执行文件读取。

## 验收

1. RuntimePreviewPanel 测试覆盖 `editorOpen=true` 时展示“编辑器” tab 和提示文案。
2. 用户离开“编辑器”页面后，“编辑器” tab 不再留在标签栏。
3. Web typecheck 通过。
4. 相关 preview panel 测试通过。
