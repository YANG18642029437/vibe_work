# Agent Dialog 镜像优化设计

## 背景

当前 `agent-dialog` sandbox 镜像基于 OpenSandbox `code-interpreter` 镜像构建，镜像用于 OpenSandbox 创建 sandbox 后在容器内启动 `agent-dialog`、Codex CLI 和 Claude/Codex provider 运行时。

本地已观察到的镜像尺寸：

```text
crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/agent-dialog:local-k8s  14.6GB
vibe-work/agent-dialog:test                                                             14.6GB
```

`docker history` 显示镜像大头主要来自 OpenSandbox `code-interpreter` 基础镜像；本项目额外新增的明显大层是安装 `pnpm`、`@openai/codex` 和 `agent-dialog` 依赖的层，约 847MB。`apps/agent-dialog/node_modules` 本地约 400MB，说明主要问题不是业务源码本身体积，而是运行时底座和依赖层。

## 核心判断

14.6GB 是单个节点首次拉取和缓存该镜像时需要承担的镜像层成本，不等于每个 sandbox 都重复占用 14.6GB。同一节点上运行多个相同 digest 的 sandbox 时，只读镜像层通常由 Docker/containerd 共享。

批量运行 sandbox 时，线性增长的主要是：

- 每个 sandbox 的 workspace/PVC。
- 容器可写层。
- 日志、临时文件和运行时缓存。
- Agent 生成的构建产物、依赖安装产物和 `.agent-state` 数据。

镜像优化的目标不应只盯着日常 `docker push` 速度。由于 registry 按 layer 去重，第一次推送后，后续改业务代码通常只上传少量变更层。真正需要优化的是新节点首次拉取速度、节点磁盘固定成本、扩容冷启动和旧镜像层堆积。

## 目标

1. 让日常修改 `agent-dialog` 代码时只构建和推送小的业务层。
2. 保持 OpenSandbox runtime 底座稳定，减少重复上传和重复拉取。
3. 降低新节点冷启动等待时间。
4. 避免 control-plane 重新承担容器内运行时安装、命令执行或 OpenSandbox 生命周期细节。
5. 保持 MVP 小闭环，先做分层治理，不急于裁剪 OpenSandbox `code-interpreter` 基础镜像。

## 非目标

- 不在 control-plane 中手写 OpenSandbox 文件、命令、端口或生命周期 HTTP 调用。
- 不把 Codex/Claude 运行时安装步骤搬到 sandbox 启动时执行。
- 不在第一阶段深度裁剪 OpenSandbox `code-interpreter` 内置工具链。
- 不把密钥、ACR 密码、LLM gateway token 写入镜像或仓库。

## 优化方案

### 1. 建立稳定 runtime base 镜像

新增长期稳定的基础镜像：

```text
agent-dialog-runtime-base
  = OpenSandbox code-interpreter
  + Node/pnpm 基础工具
  + Codex CLI
  + agent-dialog production dependencies
  + 必要的 node-pty/native 运行依赖
```

业务镜像改为：

```text
agent-dialog
  = FROM agent-dialog-runtime-base
  + agent-dialog dist
  + 启动脚本
```

这样日常修改 `apps/agent-dialog/src` 时，只有 `dist` 和少量启动文件变化。`package.json` 或 `pnpm-lock.yaml` 不变时，依赖层保持稳定。

### 2. Mirror OpenSandbox 基础镜像到 ACR

当前基础镜像来自外部 registry：

```text
sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2
```

建议先 mirror 到本项目 ACR namespace：

```text
crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/opensandbox-code-interpreter:v1.0.2
```

后续 `agent-dialog-runtime-base` 从 ACR 内部基础镜像 `FROM`。这样本地 K8s、server01 和后续节点拉取来源一致，减少跨 registry 不稳定因素。

### 3. 多阶段构建 agent-dialog

`agent-dialog` 构建应分成 build 和 runtime 两段：

- build 阶段安装 dev dependencies，执行 `pnpm build`。
- runtime 阶段只保留 production dependencies、`dist/` 和启动脚本。
- 启动命令从 `tsx src/index.ts` 收敛到 `node dist/index.js`。
- 构建后清理 npm/pnpm 缓存。

预期收益：

- 减少最终业务层体积。
- 降低运行时对 `tsx`、TypeScript 和测试依赖的依赖。
- 让业务代码变更更集中地落在小层。

### 4. 拆分构建推送脚本

现有 `scripts/deploy/build-push-local-k8s-images.sh` 会连续构建并推送 `control-plane`、`web` 和 `agent-dialog`。建议支持按服务构建：

```bash
./scripts/deploy/build-push-local-k8s-images.sh agent-dialog
./scripts/deploy/build-push-local-k8s-images.sh web
./scripts/deploy/build-push-local-k8s-images.sh control-plane
./scripts/deploy/build-push-local-k8s-images.sh all
```

默认仍可保留 `all`，但日常迭代只推修改过的服务。

### 5. 节点预拉和镜像清理

对会承载 OpenSandbox sandbox 的 K8s 节点提前预拉：

```bash
docker pull <agent-dialog-image>
```

或使用 K8s DaemonSet 进行镜像预热。镜像预热解决的是用户创建 sandbox 时的冷启动等待，不改变镜像本身体积。

同时需要为节点配置镜像清理策略，避免多个历史 digest 长期残留。Docker 本地可用 `docker image prune`，K8s/containerd 环境应依赖 kubelet image GC 或运维脚本定期巡检。

## 推荐实施顺序

1. 记录当前镜像基线：`docker images`、`docker history`、`docker system df`。
2. Mirror OpenSandbox `code-interpreter:v1.0.2` 到 ACR。
3. 新增 `agent-dialog-runtime-base` Dockerfile 和构建脚本。
4. 调整 `agent-dialog-code-interpreter.Dockerfile`，让它基于 runtime base，只复制业务构建产物和启动脚本。
5. 拆分 `build-push-local-k8s-images.sh`，支持按服务构建推送。
6. 更新准生产和本地 K8s runbook，说明 base 镜像、app 镜像、预拉和清理策略。
7. 在目标节点执行预拉，并记录首次拉取耗时。
8. 稳定后再评估是否需要裁剪 OpenSandbox `code-interpreter` 基础镜像。

## 验收方式

### 构建验收

```bash
docker build \
  -f deploy/opensandbox/agent-dialog-runtime-base.Dockerfile \
  -t <acr>/yangyongxiang/agent-dialog-runtime-base:<tag> \
  .

docker build \
  -f deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile \
  -t <acr>/yangyongxiang/agent-dialog:<tag> \
  .
```

预期：

- runtime base 可以单独构建和推送。
- 修改 `apps/agent-dialog/src` 后，业务镜像只产生小的新增 layer。
- `docker history <agent-dialog-image>` 中不再每次出现大型依赖安装层变化。

### 运行验收

使用 OpenSandbox 创建 sandbox 后：

1. `agentDialogPublicBaseUrl/healthz` 返回 `status=ok`。
2. Web 工作台能创建 session。
3. SSE 能持续输出事件。
4. Codex provider 能启动并读取 workspace。
5. Claude provider 配置不因镜像分层变化而丢失必要环境变量。

### 部署验收

1. 新节点首次拉取镜像耗时被记录。
2. 已预热节点创建 sandbox 时不再明显卡在 image pull。
3. 同一节点多 sandbox 场景下，镜像层只保留一份，workspace/PVC 成为主要增量。
4. 旧 tag/digest 可被镜像清理策略回收。

## 风险与边界

- `node-pty` 依赖 native binding，runtime base 的 Node 版本、系统库和安装架构必须与最终运行环境一致。
- 如果 `package.json` 或 `pnpm-lock.yaml` 频繁变化，依赖层仍会重建。
- 不同 ACR repository 对跨仓库 layer 复用的行为可能不同，首次推送到新 repository 仍可能较慢。
- OpenSandbox `code-interpreter` 基础镜像过大是最大体积来源，但直接裁剪可能破坏 notebook、命令执行或官方 runtime 假设，应放到后续专项处理。

## 文档同步点

实施该设计时，需要同步更新：

- `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`
- `deploy/opensandbox/start-agent-dialog-code-interpreter.sh`
- `scripts/deploy/build-push-local-k8s-images.sh`
- `docs/runbooks/sandbox-preprod-deploy.md`
- 本地 K8s / ACR 相关 runbook
- `README.md` 当前内容清单
