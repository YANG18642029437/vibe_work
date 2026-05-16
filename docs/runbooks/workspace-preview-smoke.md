# 项目预览指导 Smoke

## 前置条件

1. control-plane、agent-dialog、web 已启动。
2. 当前 session 已安装 `vibe-work-workspace-preview` Skill。
3. 浏览器已进入项目工作台。

## Web 验收

1. 打开新标签页。
2. 已安装 `vibe-work-workspace-preview` 时能看到 `预览` 工具入口。
3. 卸载或未安装 `vibe-work-workspace-preview` 时不展示 `预览` 工具入口。
4. 点击 `预览` 后打开 `预览设置` tab。
5. 左侧展示 Run Profile，中间可编辑工作目录、启动命令、端口和健康检查，右侧展示状态、预览 URL、日志和诊断按钮。
6. 点击 `AI 分析` 后，当前对话框出现一条使用 `vibe-work-workspace-preview` 的用户消息。

## API 验收

替换 `<sessionId>` 后执行：

```bash
curl -s 'http://127.0.0.1:8787/v1/sessions/<sessionId>/run-profiles'
curl -s -X PUT 'http://127.0.0.1:8787/v1/sessions/<sessionId>/run-profiles' \
  -H 'content-type: application/json' \
  -d '{"index":{"schemaVersion":1,"generatedBy":"vibe-work-workspace-preview","updatedAt":"2026-05-15T00:00:00.000Z","profiles":[]}}'
```

预期结果：

1. `GET` 返回 `index` 和 `runtimeState`。
2. `PUT` 返回保存后的 `index`。
3. workspace state root 下出现 `.agent-state/run-profiles/index.json`。

## 自动测试

```bash
pnpm --dir apps/agent-dialog test -- run-profiles
pnpm --dir apps/web test -- workspace-tool-hub workspace-preview-settings-panel use-run-profiles
```

## 常见失败点

1. 新标签页没有 `预览`：检查 Skill Center 是否返回 `vibe-work-workspace-preview` 且 `installed=true`。
2. 新标签页没有 `版本控制`：检查 Skill Center 是否返回 `vibe-work-git-governance` 且 `installed=true`。
3. 保存失败：检查 agent-dialog session 是否存在，`PUT /run-profiles` payload 是否包含 `index`。
4. 启动后无法访问：检查 profile 端口是否监听 `0.0.0.0`，以及 OpenSandbox endpoint 是否暴露。
