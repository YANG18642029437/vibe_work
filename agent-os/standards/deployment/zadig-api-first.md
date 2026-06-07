# Zadig API First

涉及 Zadig 项目、工作流、构建、部署、环境和服务变更，优先使用 Zadig OpenAPI。

```bash
./deploy/zadig/trigger-server01-build-deploy.sh
./deploy/zadig/poll-task.sh
```

- 先确认官方 API/OpenAPI 是否覆盖目标操作。
- API 能完成时必须走 API，不进入 UI。
- `ZADIG_TOKEN` 只能来自环境变量或本地安全配置，禁止写入仓库或输出日志。
- dry-run 用 `DRY_RUN=1` 查看 URL 和 payload。
- API 不覆盖、API 调用失败且需要人工判断，或用户明确要求时，才使用 Zadig UI，并说明原因。
- 脚本变更后至少运行：`bash -n deploy/zadig/*.sh`、`node --check deploy/zadig/*.mjs`、`bash deploy/zadig/test-zadig-api-scripts.sh`。
