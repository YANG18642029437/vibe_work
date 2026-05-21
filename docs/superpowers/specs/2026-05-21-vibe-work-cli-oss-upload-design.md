# vibe-work CLI OSS 上传设计

日期：2026-05-21
状态：实施中
关联模块：`apps/vibe-work-cli`、`deploy/local-k8s`、`deploy/local-fake`、`apps/control-plane`

## 背景

`vibe-work` CLI 由用户电脑下载后运行，用于本机内网访问 relay。配置页从 control-plane 读取单个 `downloadBaseUrl`，并展示 macOS/Linux 与 Windows 两种安装脚本入口，因此发布侧需要把安装脚本和 CLI 二进制放到稳定、可公开下载的 OSS 路径下。

## 目标

1. CLI 产物上传到阿里云 OSS，并按环境前缀区分。
2. fake 环境使用 `fake` 文件夹前缀，本地 K8s/dev 环境使用 `dev` 文件夹前缀。
3. `downloadBaseUrl` 只记录到版本目录，不记录具体文件名。
4. 每个版本目录包含 `install.sh` 和 `install.ps1`，页面只展示 macOS/Linux 与 Windows 两个安装命令。
5. 上传脚本不依赖开发机安装 `ossutil`，也不把 OSS 密钥写入仓库或日志。

## 非目标

1. 本轮不实现完整 CI 矩阵构建；当前开发机只能稳定构建 `darwin-arm64`。
2. 本轮不改变 control-plane 的 catalog 协议和固定文件名。
3. 本轮不把 CLI 凭证、OSS 凭证或下载签名下发给 agent-dialog。

## OSS 路径约定

对象路径固定为：

```text
{prefix}/vibe-work-cli/{version}/{filename}
{prefix}/vibe-work-cli/{version}/install.sh
{prefix}/vibe-work-cli/{version}/install.ps1
```

当前前缀：

```text
fake/vibe-work-cli/0.1.0/vibe-work-darwin-arm64
dev/vibe-work-cli/0.1.0/vibe-work-darwin-arm64
fake/vibe-work-cli/0.1.0/install.sh
dev/vibe-work-cli/0.1.0/install.ps1
```

control-plane `downloadBaseUrl` 对应为：

```text
https://vibe-work-dev.oss-cn-beijing.aliyuncs.com/fake/vibe-work-cli/0.1.0
https://vibe-work-dev.oss-cn-beijing.aliyuncs.com/dev/vibe-work-cli/0.1.0
```

## 发布脚本

新增 `deploy/cli/upload-vibe-work-cli-oss.sh`：

1. 默认从 `apps/vibe-work-cli/Cargo.toml` 读取版本号。
2. 根据本机系统映射当前可构建平台文件名。
3. 构建 `cargo build --release` 并复制产物到 `.skills/artifacts/vibe-work-cli/{version}/`。
4. 生成 `install.sh` 和 `install.ps1`，脚本内写入当前环境的 `downloadBaseUrl`，并把安装目录写入用户 PATH 配置。
5. 通过 OSS REST API V1 签名执行 `PUT Object`，不要求本机安装 `ossutil`。
6. 支持 `--env-file` 读取本地忽略的 `.env.control-plane`，但不输出密钥值。

当前开发机已发布的平台文件是 `vibe-work-darwin-arm64`。Windows、Linux 和 Intel macOS 文件名仍保留在 control-plane catalog 中，后续由 CI 或对应构建机补齐同一版本目录下的文件。

## 配置落点

1. `deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml` 记录 dev 前缀的 `VIBE_WORK_CLI_DOWNLOAD_BASE_URL`。
2. `.env.control-plane.example` 记录 fake/dev 的 baseurl 示例。
3. `docs/protocols/local-intranet.md` 记录上传路径和 baseurl 的关系，便于后续只调整 Skill 或部署配置。
