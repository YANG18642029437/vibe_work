# Control-plane Skill Source

control-plane 是官方 Skill 元数据、版本和制品的事实来源。

```text
/skill/*                         管理端 API
/agent-dialog/skills             runtime catalog
/agent-dialog/skill/*/resolve    runtime resolve
/agent-dialog/skill/artifact/*   zip stream
```

- `skillCode` 使用小写字母、数字和短横线，长度遵循现有校验。
- `versionName` 使用 semver：`x.y.z` 或 `x.y.z-suffix`。
- 只有 active Skill + latest published version + active artifact 会进入 agent-dialog catalog。
- 已发布版本不能覆盖；草稿版本覆盖时必须归档旧 artifact。
- 下载接口返回 zip stream，不走 `ResultData`。
- 不向 Web 或 agent-dialog 暴露 OSS credential、bucket secret 或长期签名 URL。
