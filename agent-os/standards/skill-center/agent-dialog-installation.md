# Agent-dialog Skill Installation

agent-dialog 负责把 control-plane Skill 安装到当前 workspace。

```text
.skills/<skillCode>/
.skills/index.yml
.agent-state/skills/registry.lock.json
```

- 安装前必须校验 zip `sha256`。
- zip 条目必须拒绝绝对路径、空字节和 `../` 路径穿越。
- 安装先写临时目录，再 rename 到 `.skills/<skillCode>`；失败时回滚旧版本。
- `.skills/index.yml` 从 registry 重建，并按 `skillCode` 排序。
- `.gitignore` 必须包含 `.skills/` 和 `.agent-state/`。
- Skill 包只解压，不执行包内脚本或二进制。
- Web 不直接调用 control-plane Skill 管理 API，只调用 agent-dialog Skill API。
