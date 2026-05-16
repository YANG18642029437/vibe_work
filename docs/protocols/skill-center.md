# Skill Center 协议

本文记录 Agent Dialog Skills Center 第一版当前事实。control-plane 负责 Skill 元数据、版本和制品代理；agent-dialog 负责 sandbox workspace 内的安装状态与文件写入；Web 只调用 agent-dialog。

## control-plane 管理 API

- `POST /skill`：创建单个 Skill。
- `GET /skill`：查询 Skill 列表，可按 `sourceType`、`categoryCode`、`status` 过滤。
- `PUT /skill/{skillCode}`：更新 Skill 基础信息。
- `POST /skill/{skillCode}/version`：上传 Skill zip 版本。
- `PUT /skill/{skillCode}/version/{versionName}`：覆盖草稿版本。
- `POST /skill/{skillCode}/version/{versionName}/publish`：发布版本。
- `POST /skill/{skillCode}/version/{versionName}/archive`：归档版本。

写接口第一版沿用 control-plane 当前鉴权边界，后续接入管理员或内部服务身份时再收紧。

## control-plane 给 agent-dialog 的 API

- `GET /agent-dialog/skills`：返回可安装 catalog，只包含 active Skill、最新 published 版本和 active package。
- `GET /agent-dialog/skill/{skillCode}/resolve?version=<versionName>`：解析目标版本、artifact 和下载入口。
- `GET /agent-dialog/skill/artifact/{artifactId}/download`：由 control-plane 代理下载 zip，不暴露 OSS 签名 URL 或对象存储凭证。

JSON API 使用 `ResultData<T>` 包裹；下载接口直接返回 zip stream。

## agent-dialog 给 Web 的 API

- `GET /v1/skills?sessionId=<agentDialogSessionId>`：Web 拉取当前会话可用 Skill 列表。agent-dialog 会调用 control-plane catalog 并合并 `.agent-state/skills/registry.lock.json` 的安装状态。
- `POST /v1/sessions/{sessionId}/skills/{skillCode}/install`：安装或更新 Skill。body 可选：`{"version":"0.1.0"}`。

`GET /v1/skills` 在未配置 control-plane 时返回：

```json
{
  "source": "unconfigured",
  "message": "control-plane base URL is not configured",
  "skills": []
}
```

## Skill registry

agent-dialog 将安装事实写入：

```text
.agent-state/skills/registry.lock.json
```

结构：

```json
{
  "schemaVersion": 1,
  "skills": [
    {
      "skillCode": "project-memory-manager",
      "displayName": "Project Memory Manager",
      "description": "维护项目记忆文档的官方 Skill",
      "sourceType": "official",
      "category": {
        "categoryCode": "development_feature",
        "displayName": "开发功能"
      },
      "versionName": "0.1.0",
      "artifactId": 1001,
      "sha256": "...",
      "installPath": ".skills/project-memory-manager",
      "entryPath": ".skills/project-memory-manager/SKILL.md",
      "source": "control_plane",
      "installedAt": "2026-05-15T10:00:00.000Z"
    }
  ]
}
```

## Skill index

zip 解压目标固定为：

```text
.skills/<skillCode>/
```

agent-dialog 重建：

```text
.skills/index.yml
```

结构：

```yaml
schemaVersion: 1
generatedAt: "2026-05-15T10:00:00.000Z"
skills:
  - skillCode: project-memory-manager
    displayName: Project Memory Manager
    description: "维护项目记忆文档的官方 Skill"
    sourceType: official
    category:
      categoryCode: development_feature
      displayName: "开发功能"
    versionName: 0.1.0
    entryPath: .skills/project-memory-manager/SKILL.md
```

`.skills/` 不进入 Git；agent-dialog 安装时会确保 `.gitignore` 包含 `.skills/`。

## Workspace system prompt

agent-dialog 不写用户项目已有 `AGENTS.md`、`CLAUDE.md`、`.codex/config.toml` 或 `.claude/`。平台运行时提示固定写入：

```text
.agent-state/agent-instructions/workspace-system-prompt.md
.agent-state/agent-instructions/manifest.json
```

Markdown 内容必须只描述平台运行时提示，不保存密钥、Token 或长期下载地址。当前内容会告诉 agent：需要使用本地 Skill 时，先读取 `.skills/index.yml`，再读取对应 `entryPath`。

## Runtime config 同步

安装后 agent-dialog 通过既有 runtime config 同步链路写两类配置。

`agent.system_prompt`：

```json
{
  "configType": "agent.system_prompt",
  "configData": {
    "configKey": "workspace-system-prompt",
    "promptFile": ".agent-state/agent-instructions/workspace-system-prompt.md",
    "content": "# Workspace Runtime Instructions\n...",
    "contentSha256": "...",
    "sections": [
      {
        "sectionKey": "workspace-skills",
        "title": "Workspace Skills",
        "source": "skill_center"
      }
    ]
  },
  "restorePolicy": "sandbox_local"
}
```

`skill.installation`：

```json
{
  "configType": "skill.installation",
  "configData": {
    "configKey": "project-memory-manager",
    "skillCode": "project-memory-manager",
    "installPath": ".skills/project-memory-manager",
    "entryPath": ".skills/project-memory-manager/SKILL.md"
  },
  "restorePolicy": "sandbox_local"
}
```

## 安全边界

- control-plane 代理下载 zip，不把 OSS credential、bucket key 或签名 URL 暴露给 Web。
- agent-dialog 校验 zip sha256，拒绝路径穿越条目。
- agent-dialog 只解压文件，不执行 Skill 包内脚本或二进制。
- `.skills/` 和 `.agent-state/` 作为运行时状态，不应提交到用户项目 Git。
- Web 不直连 control-plane Skill API。
