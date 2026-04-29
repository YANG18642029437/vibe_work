# 2026-04-29 Java AI Provider 接入执行计划（OpenAI Compatible）

## 1. 目标

把用户提供的 OpenAI 兼容网关接入 Java 后端 `ai-run`，并保证失败可回退。

## 2. 执行步骤

1. **配置层改造**
   - 在 `VibeWorkProperties` 新增 AI 配置字段。
   - 在 `application.yml` 增加 `AI_*` 环境变量映射。

2. **规划器改造**
   - 在 `AiPlanningSupport` 增加远程调用逻辑：
     - `POST /responses`
     - `POST /chat/completions`（回退）
     - 解析 JSON 结果为 `strategy/steps/command`
   - 对 `AI_MODEL=codex` 增加兼容回退：provider 不支持时重试 `gpt-5.4`。
   - 失败自动回退当前 rule-based 模板。

3. **测试与回归**
   - 更新 `AiPlanningSupportTest` 保证规则路径持续通过。
   - 运行 `mvn -pl control-plane-app -am test`。
   - 运行 `mvn -pl control-plane-app -am -DskipTests package`。
   - 执行 Docker 构建并做 K8s 链路 smoke（`ai-run -> files/read -> delete sandbox`）。

4. **本机联调**
   - 使用用户提供的 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 启动服务。
   - 执行 `POST /tasks/:id/ai-run` 验证 `planning.mode`。
   - 验证失败回退场景（禁用 AI、错误地址或不支持模型）。

5. **联调阻塞修复**
   - 若 sandbox 出现 `/workspace` 写权限问题，修复 runtime-agent workspace 初始化策略（不可写时回退 `/tmp/workspace`）。

6. **文档留痕**
   - 更新 `README.md` 索引。
   - 产出总结文档并记录测试命令、结果和风险。

## 3. 风险与应对

1. **网关响应格式不稳定**
   - 应对：增加解析兼容与强校验，不合法直接回退。

2. **密钥泄露风险**
   - 应对：只用环境变量，不写入仓库，不输出日志明文。

3. **调用超时影响体验**
   - 应对：设置超时和回退逻辑，保障 `ai-run` 可用性。
