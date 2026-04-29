# 2026-04-29 Java Control-Plane AI Provider 接入设计（OpenAI Compatible）

## 1. 背景

当前 `POST /tasks/:id/ai-run` 使用 rule-based 本地规划，未使用真实模型。  
用户已提供可用的本地 OpenAI 兼容网关信息（base URL + API Key + model），需要接入到 Java 后台。

## 2. 目标

1. `ai-run` 支持优先调用 OpenAI 兼容接口生成执行计划。
2. 接口失败、超时、返回非法格式时自动回退现有 rule-based。
3. API Key 仅通过环境变量传入，不写入仓库文件。
4. 保持现有响应结构兼容：`planning + execution`。

## 3. 配置约定

新增 `vibework` 配置：

1. `ai-enabled`：是否启用远程 AI（默认 `false`）。
2. `ai-base-url`：兼容网关地址（示例 `http://127.0.0.1:8317/v1`）。
3. `ai-api-key`：API Key（仅环境变量注入）。
4. `ai-model`：模型名（示例 `codex`）。
5. `ai-timeout-ms`：调用超时毫秒。

对应环境变量：

1. `AI_ENABLED`
2. `AI_BASE_URL`
3. `AI_API_KEY`
4. `AI_MODEL`
5. `AI_TIMEOUT_MS`

## 4. 实现方案

### 4.1 AiPlanningSupport 扩展

1. 在 `AiPlanningSupport` 中保留现有 rule-based 逻辑。
2. 增加 `buildFromRemote`：
   - 先调用 `POST {baseUrl}/responses`
   - 如果失败再调用 `POST {baseUrl}/chat/completions`
   - `Authorization: Bearer {apiKey}`
   - 让模型返回 JSON，至少包含：
     - `strategy`
     - `steps`（数组）
     - `command`
3. 解析失败或关键字段缺失时，抛出内部异常并被上层捕获回退 rule-based。
4. 对 `AI_MODEL=codex` 增加兼容回退：
   - 先尝试 `codex`
   - provider 返回不支持时自动重试 `gpt-5.4`
   - 最终都失败才回退 rule-based。

### 4.2 Runtime workspace 可写性修复（联调阻塞处理）

1. 由于历史 sandbox 镜像存在 `/workspace` 不可写风险，`runtime-agent` 启动时新增 workspace 探测：
   - 优先使用 `WORKSPACE_ROOT`；
   - 若不可写，自动回退到 `/tmp/workspace`；
   - 保证命令执行和文件写入链路可用。
2. 默认规则模板命令不再硬编码绝对 `/workspace/...`，改为相对路径，由 runtime-agent `cmd.Dir` 决定执行目录。

### 4.3 结果模式

1. 远程成功时：`planning.mode = "remote-llm"`。
2. 回退时：`planning.mode = "rule-based"`。
3. 其它结构不变。

### 4.4 安全要求

1. 禁止打印完整 API Key 到日志。
2. 禁止把 Key 写入 `application.yml` 的默认值。
3. 文档只记录变量名，不记录明文密钥。

## 5. 验证策略

1. 单元测试：规则规划路径回归通过。
2. 构建验证：`mvn -pl control-plane-app -am test` + `package`。
3. 联调验证：
   - 用环境变量启动 Java 服务。
   - 调用 `POST /tasks/:id/ai-run`，确认 `planning.mode=remote-llm` 且 `execution.exitCode=0`。
   - 触发失败场景，确认自动回退 `rule-based`。
4. Docker/K8s 验证：
   - 使用指定 runtime 镜像执行 `ai-run`，验证文件可写与 sandbox 清理。

## 6. 非目标

1. 本阶段不做复杂多模型路由（仅提供 `codex -> gpt-5.4` 兼容回退）。
2. 本阶段不做 prompt 历史长记忆。
3. 本阶段不做流式返回。
