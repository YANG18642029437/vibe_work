# runtime-agent

容器内受控执行入口（Go 实现）。

## 本地运行

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
export PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH"
go run ./main.go
```

默认监听：`0.0.0.0:8080`  
默认 workspace：`/workspace`

## 测试

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
export PATH="/Users/yangyongxiang/Desktop/dev/go1.22.9/bin:$PATH"
go test ./...
```

## 镜像构建

```bash
cd /Users/yangyongxiang/Desktop/code/my_workspace/vibe_work/apps/runtime-agent
docker build -t vibe-work-runtime-agent:local .
```
