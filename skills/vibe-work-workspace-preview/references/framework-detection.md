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
