# 本机内网 CLI 下载 Catalog 设计

日期：2026-05-21  
状态：实施中  
关联模块：`apps/control-plane`、`apps/agent-dialog`、`apps/web`、`skills/vibe-work-local-intranet`

## 背景

内网穿透配置页需要展示 `vibe-work` CLI 的真实下载命令。下载域名和版本随 dev/test/prod 环境变化，但平台文件名固定，因此不需要为每个平台配置完整 URL。

## 目标

1. control-plane 配置一个 `downloadBaseUrl`，该 URL 已包含版本路径。
2. control-plane 按固定文件名生成 macOS、Linux、Windows 的 CLI 下载 catalog。
3. agent-dialog 在 local-intranet state 中透传该 catalog。
4. Web 在配置页展示按平台可复制的安装命令。

## 非目标

1. 不在 agent-dialog 配置 CLI 下载地址。
2. 不配置每个平台的文件名或完整下载 URL。
3. 不实现自动识别用户系统和一键安装。

## 文件名约定

```text
vibe-work-darwin-arm64
vibe-work-darwin-amd64
vibe-work-linux-arm64
vibe-work-linux-amd64
vibe-work-windows-arm64.exe
vibe-work-windows-amd64.exe
```

## 配置

```yaml
vibe-work:
  cli:
    download-base-url: "https://test.example.com/downloads/vibe-work-cli/0.1.3"
```

最终 URL：

```text
{downloadBaseUrl}/vibe-work-darwin-arm64
{downloadBaseUrl}/vibe-work-windows-amd64.exe
```
