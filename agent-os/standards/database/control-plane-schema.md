# Control-plane Schema

control-plane 数据库 schema 由 Flyway 管理，测试 schema 需要同步维护。

```text
apps/control-plane/control-plane-app/src/main/resources/db/migration/V*.sql
apps/control-plane/control-plane-app/src/test/resources/schema.sql
```

- 新增持久化字段先加 Flyway migration，再同步 H2 测试 schema。
- migration 需兼容历史库：优先使用 `IF NOT EXISTS`、回填默认值，再加非空约束。
- runtime 事实表以 `vw_` 前缀命名。
- sandbox runtime config 使用 `project_id + config_type + configData.configKey` 去重，`status='deleted'` 作为软删除例外。
- Skill Center 表保留数据库约束：source/status/version/sha/provider 等校验不能只放 Java 层。
- 历史 migration 接管时允许 `CONTROL_PLANE_FLYWAY_IGNORE_MIGRATION_PATTERNS=*:missing`，但新变更仍必须可 validate。
