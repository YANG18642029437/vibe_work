# Control-plane OpenSandbox 单模式设计

## 背景

`dockerOpenSandbox` 和 `kubernetesOpenSandbox` 在 control-plane 内的业务语义相同：都通过 OpenSandbox official JVM SDK 创建、查询、解析 endpoint 和挂载 workspace volume。Docker/Kubernetes 只是 OpenSandbox server 后端 runtime 的部署差异，不应在 Java control-plane 里形成两套 gateway 或两套业务模式。

## 目标

1. control-plane 对 OpenSandbox 只保留一个真实模式：`openSandbox`。
2. `dockerOpenSandbox` 和 `kubernetesOpenSandbox` 作为过渡兼容别名解析到 `openSandbox`。
3. 主配置入口改为 `vibe-work.sandbox.opensandbox`。
4. 根级旧配置 `vibe-work.opensandbox` 仅用于兼容合并，不再作为当前推荐入口。
5. 删除 `DockerOpenSandboxGateway` / `KubernetesOpenSandboxGateway` 的业务分叉，统一使用 `OpenSandboxGateway`。

## 非目标

1. 不改变 OpenSandbox server 自身的 Docker/Kubernetes runtime 配置。
2. 不删除历史 spec/plan 中作为背景存在的旧模式描述。
3. 不改变 workspace persistence 的 `pvc` 抽象。

## 设计

`SandboxMode` 调整为：

```text
FAKE_SANDBOX -> fakeSandbox
OPEN_SANDBOX -> openSandbox
```

兼容映射：

```text
dockerOpenSandbox -> OPEN_SANDBOX
kubernetesOpenSandbox -> OPEN_SANDBOX
```

配置合并顺序：

```text
vibe-work.opensandbox          # legacy
vibe-work.sandbox.opensandbox  # current, highest priority
```

Spring wiring：

```text
fakeSandbox -> FakeSandboxGateway
openSandbox -> OpenSandboxGateway
```

`OpenSandboxGateway` 直接继承 `AbstractOpenSandboxGateway`，不再通过 Docker/K8s 子类表达运行时差异。

## 验证

1. `SandboxRuntimePropertiesTest` 覆盖 `openSandbox`、旧别名和新配置绑定。
2. `AbstractOpenSandboxGatewayTest` 使用 `OpenSandboxGateway` 验证 workspace volume 映射。
3. 运行 `mvn -f apps/control-plane/pom.xml test`。
