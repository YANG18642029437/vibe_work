# Framework Detection

## 优先扫描

```text
README.md
package.json
pnpm-workspace.yaml
turbo.json
nx.json
vite.config.*
next.config.*
astro.config.*
svelte.config.*
angular.json
Dockerfile
docker-compose.yml
compose.yaml
.env.example
Makefile
pom.xml
build.gradle
requirements.txt
pyproject.toml
go.mod
Cargo.toml
```

## 识别规则

1. `vite.config.*` 或 `scripts.dev` 包含 `vite`：frontend，默认端口 5173，启动命令补 `--host 0.0.0.0`。
2. `next.config.*` 或 `scripts.dev` 包含 `next dev`：frontend，默认端口 3000，启动命令补 `-H 0.0.0.0`。
3. `astro.config.*`：frontend/docs，默认端口 4321。
4. `storybook`：docs，默认端口 6006。
5. `pom.xml`、`build.gradle`：backend，记录 Java 版本和启动命令。
6. `pyproject.toml`、`requirements.txt`：backend/worker，记录 Python 版本、虚拟环境和启动命令。
7. `go.mod`：backend/worker，记录 Go 版本和 `go run` 或二进制启动方式。
8. `docker-compose.yml` 或 `compose.yaml`：依赖服务优先标记为 `database` 或 `custom`，第一版不自动启动破坏性依赖。

识别后必须向用户说明每个 profile 的来源证据，例如命中了哪个配置文件、脚本或 README 命令。

## 运行环境落地规则

1. 如果项目声明了特定 Java、Go、Python 或 Node 版本，不要只写入展示字段；先在当前环境查找可用版本和安装目录。
2. 能找到路径或版本管理器配置时，把实际会影响进程的配置写入 Run Profile `env`，例如 `JAVA_HOME`、`GOROOT`、`PYENV_VERSION`、`PATH`。
3. 找不到时不要猜路径，在最终输出中列出缺少的运行环境、项目证据和建议安装方式。
4. 命令前缀中的 `JAVA_HOME=... mvn ...`、`PYENV_VERSION=... python ...` 可以迁移到 `env`，让 install/build/start 命令保持可读。

## 多项目归属规则

1. 每个 profile 的 `cwd` 应落在实际项目目录，避免都指向仓库根目录。
2. `watchScopes` 优先使用项目根目录；如果一个 profile 依赖共享包，可以额外加入明确共享目录，例如 `packages/ui`。
3. 只有能从 workspace 配置、import 路径或 README 看出影响关系时，才把共享目录加入多个 profile。
4. 不能确认影响范围时，保持 profile 自身目录，并在摘要里说明需要用户确认共享依赖范围。
