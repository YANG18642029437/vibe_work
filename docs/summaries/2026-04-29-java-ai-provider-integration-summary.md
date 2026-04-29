# 2026-04-29 Java AI Provider 接入总结（OpenAI Compatible）

## 1. 本阶段目标

基于用户提供的配置接入本地 OpenAI 兼容网关：

1. `AI_BASE_URL=http://127.0.0.1:8317/v1`
2. `AI_API_KEY=your-api-key-1`
3. `AI_MODEL=codex`

并确保 `POST /tasks/:id/ai-run` 在远程模型不可用时可自动回退，不影响任务执行链路。

## 2. 完成情况

### 2.1 Java control-plane 已接入远程 AI 规划

1. 新增配置项（`VibeWorkProperties` + `application.yml`）：
   - `ai-enabled`
   - `ai-base-url`
   - `ai-api-key`
   - `ai-model`
   - `ai-timeout-ms`
2. `AiPlanningSupport` 改造：
   - 优先调用 `POST /responses`
   - 回退调用 `POST /chat/completions`
   - 解析 `strategy/steps/command` JSON 结构
   - 失败自动回退 `rule-based`
3. 对 `AI_MODEL=codex` 增加兼容回退：
   - `codex` 不被 provider 支持时自动重试 `gpt-5.4`
   - 成功后返回 `planning.mode=remote-llm`

### 2.2 Sandbox 执行链路阻塞修复

联调发现历史 runtime 镜像在部分 pod 中存在 `/workspace` 不可写，导致命令执行写文件失败。已完成：

1. `runtime-agent` 启动时检测 workspace 是否可写。
2. 若 `WORKSPACE_ROOT` 不可写，自动回退到 `/tmp/workspace`。
3. 规则模板命令改为相对路径，避免硬编码绝对 `/workspace/...` 带来的权限耦合。
4. Dockerfile 增加 `/workspace` 目录创建和 `chown`，降低镜像侧权限问题。

## 3. 验证记录

### 3.1 Java 单测与构建

在 `apps/control-plane-java` 执行：

```bash
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am test
JAVA_HOME=/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home PATH=$JAVA_HOME/bin:$PATH mvn -pl control-plane-app -am -DskipTests package
```

结果：两条命令均 `BUILD SUCCESS`。

### 3.2 Docker 构建

在 `apps/runtime-agent` 执行：

```bash
docker build -t vibe-work-runtime-agent:aifix-20260429 .
```

结果：构建成功。

### 3.3 本机 Docker/K8s smoke（AI 远程规划 + 执行）

Java 服务启动环境变量（节选）：

```bash
AI_ENABLED=true
AI_BASE_URL=http://127.0.0.1:8317/v1
AI_API_KEY=your-api-key-1
AI_MODEL=codex
```

执行链路：

1. `POST /projects`
2. `POST /projects/:id/tasks`
3. `POST /tasks/:id/ai-run`（指定 `image=vibe-work-runtime-agent:aifix-20260429`）
4. `GET /tasks/:id/files/read?path=index.html`
5. `DELETE /sandboxes/:id`

关键结果：

```json
{
  "planningMode": "remote-llm",
  "strategy": "create_single_html_file",
  "exitCode": 0,
  "fileHasHtml": true,
  "deleteOk": true
}
```

## 4. 风险与说明

1. provider 对 `codex` 的直接支持取决于本地网关配置；当前已通过 `codex -> gpt-5.4` 兼容回退保证可用性。
2. 本阶段仅完成 AI 规划接入与执行链路稳定性修复，未引入流式返回和多模型策略管理。
