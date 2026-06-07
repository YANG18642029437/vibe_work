# K8s OpenSandbox Deployment

K8s 模式只暴露 Web，对内通过 nginx 反代 control-plane 和 OpenSandbox server。

```text
web /api/         -> control-plane
web /opensandbox/ -> opensandbox-server
```

- control-plane runtime 必须是 `openSandbox`，并通过官方 JVM SDK 管理 sandbox。
- 不在 control-plane 中手写 Kubernetes/OpenSandbox HTTP 管理 sandbox 生命周期、文件、命令或端口。
- `agent-dialog` 运行时 env 由 control-plane 创建 sandbox 时注入。
- OpenSandbox server 保持 ClusterIP；浏览器通过 Web 同源 `/opensandbox/...` 访问 sandbox proxy。
- Run Profile 预览不能直接暴露 sandbox 内 `127.0.0.1:<port>`，必须改写为当前部署形态可访问的 proxy URL。
- PVC/volume 由 OpenSandbox `Volume/PVC` 抽象创建；删除 sandbox 不代表删除 PVC。
