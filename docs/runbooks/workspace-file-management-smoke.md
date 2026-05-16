# Workspace 文件管理 Smoke

日期：2026-05-16  
状态：当前可执行

## 前置条件

1. control-plane、agent-dialog runtime 和 Web 工作台已启动。
2. 打开任意项目工作台，并等待 sandbox / agent-dialog session ready。
3. 如果要验证隐藏文件，先在 `Agent Dialog 设置` 中开启 `显示隐藏文件和文件夹`。

## 验收步骤

1. 打开左侧文件树，确认所有目录默认关闭，并且同级目录排在文件上方。
2. 展开 `src/` 或任意可写目录。
3. 点击顶部 `新建文件`，创建 `smoke-file.txt`。
4. 打开 `smoke-file.txt`，点击 `编辑`，输入 `hello workspace file management`，点击 `保存`。
5. 重新打开该文件，确认内容仍然存在。
6. 右键该文件，点击 `复制路径`，确认剪贴板为 workspace 相对路径，例如 `src/smoke-file.txt`。
7. 右键该文件，点击 `引用到对话`，确认对话输入框出现 `引用文件：src/smoke-file.txt`，且不会自动发送。
8. 右键该文件，点击 `重命名`，改为 `smoke-file-renamed.txt`。
9. 右键该文件，点击 `删除` 并确认，确认文件树中该文件消失。
10. 点击顶部 `新建文件夹`，创建 `smoke-folder`，确认新目录默认收起。
11. 右键 `smoke-folder`，点击 `上传`，上传一个小文本文件，确认上传后可在目录内看到并预览。
12. 开启隐藏文件展示后刷新，确认 `.agent-state/` 可见，`.git/` 不可见。

## 预期结果

- 所有写操作都通过 agent-dialog workspace mutation API 完成。
- 写操作完成后，文件树、当前文件预览和 changed files 都会刷新。
- 删除目录前会出现确认。
- 二进制文件不展示编辑入口。
- `.git/` 不可展示、不可预览、不可 mutation。

## 常见失败点

- 如果右键菜单没有出现，确认当前点击的是文件树条目，不是滚动条或空白区域。
- 如果隐藏文件不可操作，确认 `Agent Dialog 设置` 已开启 `显示隐藏文件和文件夹`。
- 如果上传失败，先确认目标目录存在，且没有同名文件冲突。
- 如果保存失败，确认文件不是目录、不是二进制文件，且内容没有超过写入大小限制。
