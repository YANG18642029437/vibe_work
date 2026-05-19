import {
  dag,
  Container,
  Directory,
  Secret,
  object,
  func,
} from "@dagger.io/dagger";

import {
  imageRef,
  parseServices,
  repositoryForService,
  type ReleaseService,
} from "./release-config.ts";

const npmRegistry = "https://registry.npmmirror.com";
const toolchainTag = "agent-dialog-toolchain-v1";

@object()
export class VibeWork {
  @func()
  async test(source: Directory): Promise<string> {
    const controlPlane = await this.controlPlaneBuilder(source)
      .withExec(["mvn", "-f", "apps/control-plane/pom.xml", "test"])
      .stdout();

    const agentDialog = await this.nodeWorkspace(source)
      .withExec(["pnpm", "--dir", "apps/agent-dialog", "install", "--frozen-lockfile"])
      .withExec(["pnpm", "--dir", "apps/agent-dialog", "test"])
      .stdout();

    const web = await this.nodeWorkspace(source)
      .withExec(["pnpm", "--dir", "apps/web", "install", "--frozen-lockfile"])
      .withExec(["pnpm", "--dir", "apps/web", "typecheck"])
      .withExec(["pnpm", "--dir", "apps/web", "test"])
      .stdout();

    return [controlPlane, agentDialog, web].join("\n");
  }

  @func()
  buildControlPlaneImage(source: Directory): Container {
    const build = this.controlPlaneBuilder(source)
      .withExec([
        "mvn",
        "-f",
        "apps/control-plane/pom.xml",
        "-pl",
        "control-plane-app",
        "-am",
        "package",
        "-DskipTests",
      ]);

    return dag
      .container()
      .from("public.ecr.aws/docker/library/eclipse-temurin:21-jre")
      .withWorkdir("/app")
      .withFile(
        "/app/control-plane-app.jar",
        build.file(
          "/workspace/apps/control-plane/control-plane-app/target/control-plane-app-0.1.0.jar",
        ),
      )
      .withExposedPort(8080)
      .withEntrypoint(["java", "-jar", "/app/control-plane-app.jar"]);
  }

  @func()
  buildWebImage(source: Directory): Container {
    const build = this.nodeWorkspace(source)
      .withEnvVariable("VITE_CONTROL_PLANE_BASE_URL", "/api")
      .withExec(["pnpm", "--dir", "apps/web", "install", "--frozen-lockfile"])
      .withExec(["pnpm", "--dir", "apps/web", "build"]);

    return dag
      .container()
      .from("public.ecr.aws/docker/library/nginx:1.27-alpine")
      .withFile(
        "/etc/nginx/conf.d/default.conf",
        source.file("deploy/web/nginx.conf"),
      )
      .withDirectory(
        "/usr/share/nginx/html",
        build.directory("/workspace/apps/web/dist"),
      )
      .withExposedPort(80);
  }

  @func()
  buildAgentDialogToolchainImage(registry: string, namespace: string): Container {
    return this.buildAgentDialogToolchainImageWithAuth(registry, namespace);
  }

  private buildAgentDialogToolchainImageWithAuth(
    registry: string,
    namespace: string,
    registryUsername?: string,
    registryPassword?: Secret,
  ): Container {
    return this
      .registryContainer(registry, registryUsername, registryPassword)
      .from(imageRef(registry, namespace, "opensandbox-code-interpreter", "v1.0.2"))
      .withWorkdir("/opt/vibe-work/agent-dialog")
      .withEnvVariable("npm_config_registry", npmRegistry)
      .withEntrypoint([])
      .withExec([
        "npm",
        "install",
        "-g",
        "pnpm@10.33.0",
        "node-gyp@11.4.2",
        "@openai/codex@0.128.0",
        `--registry=${npmRegistry}`,
      ]);
  }

  @func()
  buildAgentDialogImage(
    source: Directory,
    registry: string,
    namespace: string,
  ): Container {
    return this.configureAgentDialogRuntime(
      this.buildAgentDialogToolchainImage(registry, namespace),
      source,
    );
  }

  @func()
  async publishAgentDialogBaseImages(
    registry: string,
    namespace: string,
    registryUsername: string,
    registryPassword: Secret,
  ): Promise<string> {
    const mirroredBase = imageRef(
      registry,
      namespace,
      "opensandbox-code-interpreter",
      "v1.0.2",
    );
    const toolchain = imageRef(
      registry,
      namespace,
      "agent-dialog-toolchain",
      toolchainTag,
    );

    const baseDigest = await dag
      .container()
      .withRegistryAuth(registry, registryUsername, registryPassword)
      .from(
        "sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2",
      )
      .publish(mirroredBase);

    const toolchainDigest = await this
      .buildAgentDialogToolchainImageWithAuth(
        registry,
        namespace,
        registryUsername,
        registryPassword,
      )
      .withRegistryAuth(registry, registryUsername, registryPassword)
      .publish(toolchain);

    return [`${mirroredBase}@${baseDigest}`, `${toolchain}@${toolchainDigest}`].join(
      "\n",
    );
  }

  @func()
  async publishAgentDialogToolchainImage(
    registry: string,
    namespace: string,
    registryUsername: string,
    registryPassword: Secret,
  ): Promise<string> {
    const toolchain = imageRef(
      registry,
      namespace,
      "agent-dialog-toolchain",
      toolchainTag,
    );
    const digest = await this
      .buildAgentDialogToolchainImageWithAuth(
        registry,
        namespace,
        registryUsername,
        registryPassword,
      )
      .withRegistryAuth(registry, registryUsername, registryPassword)
      .publish(toolchain);

    return `${toolchain}@${digest}`;
  }

  @func()
  async publishLocalK8s(
    source: Directory,
    registry: string,
    namespace: string,
    tag: string,
    registryUsername: string,
    registryPassword: Secret,
    services = "all",
  ): Promise<string> {
    const selected = parseServices(services);
    const published: string[] = [];

    for (const service of selected) {
      const image = imageRef(
        registry,
        namespace,
        repositoryForService(service),
        tag,
      );
      const digest = await this.buildServiceImage(
        source,
        registry,
        namespace,
        service,
        registryUsername,
        registryPassword,
      )
        .withRegistryAuth(registry, registryUsername, registryPassword)
        .publish(image);
      published.push(`${image}@${digest}`);
    }

    return published.join("\n");
  }

  @func()
  async promoteLocalK8s(
    source: Directory,
    registry: string,
    namespace: string,
    tag: string,
    services = "all",
    commit = false,
  ): Promise<string> {
    parseServices(services);
    const workspace = dag
      .container()
      .from("public.ecr.aws/docker/library/node:24-alpine")
      .withDirectory("/workspace", source, {
        exclude: this.promotionExcludedPaths(),
      })
      .withWorkdir("/workspace")
      .withExec(["apk", "add", "--no-cache", "bash", "git", "kustomize", "yq"])
      .withEnvVariable("ACR_REGISTRY", registry)
      .withEnvVariable("ACR_NAMESPACE", namespace)
      .withEnvVariable("IMAGE_TAG", tag)
      .withEnvVariable("SERVICES", services)
      .withExec(["bash", "deploy/local-k8s/promote-images.sh"]);

    if (!commit) {
      return await workspace
        .withExec(["git", "diff", "--", "deploy/gitops/local-k8s"])
        .stdout();
    }

    return await workspace
      .withExec(["git", "add", "deploy/gitops/local-k8s"])
      .withExec([
        "git",
        "-c",
        "user.name=vibe-work-dagger",
        "-c",
        "user.email=vibe-work-dagger@example.invalid",
        "commit",
        "-m",
        `chore: promote local k8s ${services} ${tag}`,
      ])
      .stdout();
  }

  private buildServiceImage(
    source: Directory,
    registry: string,
    namespace: string,
    service: ReleaseService,
    registryUsername?: string,
    registryPassword?: Secret,
  ): Container {
    if (service === "control-plane") {
      return this.buildControlPlaneImage(source);
    }
    if (service === "web") {
      return this.buildWebImage(source);
    }
    return this.configureAgentDialogRuntime(
      this.buildAgentDialogToolchainImageWithAuth(
        registry,
        namespace,
        registryUsername,
        registryPassword,
      ),
      source,
    );
  }

  private configureAgentDialogRuntime(base: Container, source: Directory): Container {
    return base
      .withWorkdir("/opt/vibe-work/agent-dialog")
      .withEnvVariable("AGENT_DIALOG_HOST", "0.0.0.0")
      .withEnvVariable("AGENT_DIALOG_PORT", "8787")
      .withFile("package.json", source.file("apps/agent-dialog/package.json"))
      .withFile("pnpm-lock.yaml", source.file("apps/agent-dialog/pnpm-lock.yaml"))
      .withFile("tsconfig.json", source.file("apps/agent-dialog/tsconfig.json"))
      .withFile(
        "/opt/scripts/dev/fix-node-pty-permissions.sh",
        source.file("deploy/local-fake/fix-node-pty-permissions.sh"),
      )
      .withExec(["pnpm", "config", "set", "registry", npmRegistry])
      .withExec(["pnpm", "install", "--frozen-lockfile"])
      .withDirectory("src", source.directory("apps/agent-dialog/src"))
      .withFile(
        "/usr/local/bin/start-agent-dialog-code-interpreter.sh",
        source.file("deploy/opensandbox/start-agent-dialog-code-interpreter.sh"),
      )
      .withExec(["pnpm", "build"])
      .withExec(["chmod", "+x", "/usr/local/bin/start-agent-dialog-code-interpreter.sh"])
      .withExposedPort(8080)
      .withExposedPort(8787)
      .withEntrypoint(["/usr/local/bin/start-agent-dialog-code-interpreter.sh"]);
  }

  private registryContainer(
    registry: string,
    registryUsername?: string,
    registryPassword?: Secret,
  ): Container {
    if (registryUsername === undefined || registryPassword === undefined) {
      return dag.container();
    }
    return dag
      .container()
      .withRegistryAuth(registry, registryUsername, registryPassword);
  }

  private controlPlaneBuilder(source: Directory): Container {
    return dag
      .container()
      .from("public.ecr.aws/docker/library/maven:3.9.9-eclipse-temurin-21")
      .withWorkdir("/workspace")
      .withDirectory("/workspace", source, { exclude: this.excludedPaths() });
  }

  private nodeWorkspace(source: Directory): Container {
    return dag
      .container()
      .from("public.ecr.aws/docker/library/node:24-alpine")
      .withWorkdir("/workspace")
      .withEnvVariable("npm_config_registry", npmRegistry)
      .withDirectory("/workspace", source, { exclude: this.excludedPaths() })
      .withExec(["npm", "install", "-g", "pnpm@10.33.0", `--registry=${npmRegistry}`])
      .withExec(["pnpm", "config", "set", "registry", npmRegistry]);
  }

  private excludedPaths(): string[] {
    return [
      ".git",
      "dagger/sdk",
      "apps/web/node_modules",
      "apps/agent-dialog/node_modules",
      "apps/control-plane/**/target",
      "node_modules",
      "target",
    ];
  }

  private promotionExcludedPaths(): string[] {
    return this.excludedPaths().filter((path) => path !== ".git");
  }
}
