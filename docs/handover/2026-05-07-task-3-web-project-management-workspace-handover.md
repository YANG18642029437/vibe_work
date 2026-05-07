# Task 3 Web 项目管理和工作台交接说明

## 本地启动顺序

终端 A：

```bash
AGENT_DIALOG_PORT=8787 pnpm --dir apps/agent-dialog dev
```

终端 B：

```bash
bash ./scripts/with-env.sh mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run
```

终端 C：

```bash
pnpm --dir apps/web dev --host 127.0.0.1 --port 5173
```

浏览器打开：

```text
http://127.0.0.1:5173
```

## 人工验收路径

1. 打开项目管理首页。
2. 点击“新建项目”，输入名称和描述，选择 `Codex` 或 `Claude`。
3. 创建成功后，项目卡片应展示 `未启动`。
4. 点击项目卡片“打开”，进入三栏工作台。
5. 等待左栏连接状态变为“已连接”。
6. 在左栏发送消息，fake provider 应返回流式 assistant 文本。
7. 使用第二个浏览器 tab 打开同一项目，旧 tab 应收到 `browser_takeover` 并禁用输入。

## 下一步建议

- Task 4 做 Web + control-plane + local agent-dialog 的端到端 smoke 脚本，减少人工 curl 和浏览器步骤。
- 给 control-plane 增加真实持久化前，继续接受“重启后项目丢失”的 MVP 限制。
- 文件树应等待 OpenSandbox official SDK 文件 API 接入后再做真实展示。
- 预览入口暂时保持 Todo，不在 Task 4 抢先扩展。
