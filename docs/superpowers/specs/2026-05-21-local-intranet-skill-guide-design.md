# 本机内网 Skill 指引初始化设计

日期：2026-05-21  
状态：实施中  
关联模块：`skills/vibe-work-local-intranet`、`apps/agent-dialog`、`apps/web`、`docs/protocols`

## 背景

“内网穿透配置”页当前只展示连接状态、allowlist 和最近请求。用户还需要在同一页面看到 `vibe-work` CLI 的安装指引和使用指引，并且这些文案未来应该能通过修改 Skill 更新，而不是每次改 Web 代码。

## 目标

1. `vibe-work-local-intranet` Skill 提供结构化的 CLI 安装和使用指引。
2. agent-dialog 在读取本机内网状态时，从当前 workspace 已安装的 `.skills/vibe-work-local-intranet` 初始化 guide。
3. Web 配置页只展示 API 返回的 guide，不把长期文案硬编码为唯一来源。
4. 当 Skill guide 文件缺失或格式异常时，agent-dialog 返回内置 fallback，保证页面可用。

## 非目标

1. 不在本次实现二进制自动下载、自动更新或后台服务安装。
2. 不引入 control-plane 管理链路。
3. 不改变 allowlist、relay 和 connector 协议。

## 结构

Skill 新增：

```text
skills/vibe-work-local-intranet/references/cli-guide.json
```

agent-dialog 读取优先级：

```text
<workspacePath>/.skills/vibe-work-local-intranet/references/cli-guide.json
  -> 内置 fallback guide
```

API 扩展：

```json
{
  "guide": {
    "schemaVersion": 1,
    "source": "skill",
    "cliInstall": {
      "title": "CLI 安装指引",
      "description": "在当前电脑准备 vibe-work CLI。",
      "steps": ["..."],
      "commands": ["..."]
    },
    "usage": {
      "title": "使用指引",
      "description": "启动 CLI 连接当前 agent-dialog。",
      "steps": ["..."],
      "commands": ["..."]
    }
  }
}
```

`source` 用于调试来源；页面不要求用户理解该字段。

## 页面展示

配置页在“连接状态”和 allowlist 之间新增两块：

1. CLI 安装指引：展示 Skill 提供的安装步骤和命令。
2. 使用指引：展示创建 lease、复制 WebSocket URL、启动 `vibe-work local-intranet connect`、保持终端运行等步骤。

页面上的代码块必须来自 guide 的 `commands`。后续改指引时，只需要更新 Skill 的 `references/cli-guide.json`，重新发布并安装 Skill。

## 验证

1. agent-dialog 路由测试覆盖从 workspace `.skills` 读取 guide。
2. Web 面板测试覆盖展示 guide 的标题、步骤和命令。
3. 类型检查覆盖 API 字段变更。
