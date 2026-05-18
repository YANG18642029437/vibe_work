# Local K8s Dagger Argo CD GitOps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the local K8s Dockerfile plus direct apply flow with Dagger-native image builds, same-repo GitOps manifests, Argo CD sync, and local script-managed secrets.

**Architecture:** Dagger becomes the only image build and publish entrypoint. Argo CD watches `deploy/gitops/local-k8s/k8s` after the GitOps commit is pushed. `deploy/local-k8s` keeps only local platform helpers such as env loading, Secret creation, OpenSandbox install, Argo CD bootstrap, and smoke tests.

**Tech Stack:** Dagger TypeScript SDK, TypeScript helper tests with `tsx --test`, Maven 3.9.9 / JDK 21, Node 24 / pnpm 10.33.0, NGINX 1.27, Kustomize, yq, kubectl, Helm, Argo CD, OpenSandbox code-interpreter.

---

## File Structure

Create:

- `dagger.json`: Dagger TypeScript module declaration.
- `dagger/package.json`: Dagger module dependencies and local helper test scripts.
- `dagger/tsconfig.json`: TypeScript compiler settings with decorators enabled.
- `dagger/src/index.ts`: Dagger object with public functions.
- `dagger/src/release-config.ts`: Pure helpers for service parsing, image names, and tags.
- `dagger/src/release-config.test.ts`: Node test coverage for helper behavior.
- `deploy/gitops/local-k8s/application.template.yaml`: Argo CD Application template.
- `deploy/gitops/local-k8s/k8s/*`: GitOps copy of current local K8s manifests.
- `deploy/local-k8s/bootstrap-argocd.sh`: Render and apply Argo CD Application.
- `deploy/local-k8s/README.md`: Local K8s GitOps runbook.

Modify:

- `deploy/local-k8s/install-opensandbox.sh`: Read OpenSandbox values from GitOps directory.
- `deploy/local-k8s/build-push-images.sh`: Replace behavior with a failure message pointing to Dagger.
- `deploy/local-k8s/apply.sh`: Replace behavior with a failure message pointing to Argo CD.
- `deploy/local-k8s/create-secrets.sh`: Keep script-managed Secret model and tighten logging.
- `deploy/gitops/local-k8s/k8s/kustomization.yaml`: Add image overrides and include migrated resources.
- `deploy/gitops/local-k8s/k8s/control-plane.yaml`: Use stable logical image names.
- `deploy/gitops/local-k8s/k8s/web.yaml`: Use stable logical image names.
- `deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml`: Keep `AGENT_DIALOG_IMAGE` as the selected agent-dialog runtime image.
- `README.md`: Register the new implementation plan and update local K8s entry text.
- `docs/runbooks/local-k8s-aliyun-deploy.md`: Replace old local K8s flow.
- `docs/runbooks/smoke-tests.md`: Remove local K8s Dockerfile build guidance.
- `docs/runbooks/sandbox-preprod-deploy.md`: Keep server01-specific Dockerfile notes only where still applicable.
- `docs/.ai/doc-index.yaml`: Ensure local K8s runbook remains indexed.
- `docs/.ai/module-index.yaml`: Add `dagger` and `deploy/gitops/local-k8s` support paths where useful.

Delete after replacement:

- `deploy/control-plane.Dockerfile`
- `deploy/web.Dockerfile`
- `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`

Do not modify:

- `deploy/server01-k8s/*`
- `deploy/zadig/*`
- Runtime business logic in `apps/control-plane`, `apps/agent-dialog`, or `apps/web`

---

### Task 1: Dagger Module Skeleton And Release Helpers

**Files:**
- Create: `dagger.json`
- Create: `dagger/package.json`
- Create: `dagger/tsconfig.json`
- Create: `dagger/src/release-config.ts`
- Create: `dagger/src/release-config.test.ts`

- [ ] **Step 1: Write the failing helper tests**

Create `dagger/src/release-config.test.ts`:

```ts
import assert from "node:assert/strict";
import test from "node:test";

import {
  imageRef,
  parseServices,
  shortShaTag,
  type ReleaseService,
} from "./release-config.ts";

test("parseServices defaults to all release services", () => {
  assert.deepEqual(parseServices(undefined), [
    "control-plane",
    "web",
    "agent-dialog",
  ] satisfies ReleaseService[]);
});

test("parseServices accepts one service", () => {
  assert.deepEqual(parseServices("agent-dialog"), ["agent-dialog"]);
});

test("parseServices accepts comma-separated services and removes duplicates", () => {
  assert.deepEqual(parseServices("web,agent-dialog,web"), [
    "web",
    "agent-dialog",
  ]);
});

test("parseServices rejects unknown services", () => {
  assert.throws(
    () => parseServices("worker"),
    /Unknown service "worker". Allowed values: control-plane, web, agent-dialog, all/,
  );
});

test("shortShaTag uses the local-k8s prefix", () => {
  assert.equal(shortShaTag("54dd74e9b13a"), "local-k8s-54dd74e");
});

test("imageRef joins registry namespace repository and tag", () => {
  assert.equal(
    imageRef("registry.example.com", "team", "agent-dialog", "local-k8s-54dd74e"),
    "registry.example.com/team/agent-dialog:local-k8s-54dd74e",
  );
});
```

- [ ] **Step 2: Add Dagger package scaffolding**

Create `dagger.json`:

```json
{
  "name": "vibe-work",
  "sdk": "typescript",
  "source": "dagger"
}
```

Create `dagger/package.json`:

```json
{
  "name": "@vibework/dagger",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "tsx --test src/*.test.ts",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  },
  "dependencies": {
    "@dagger.io/dagger": "^0.18.19"
  },
  "devDependencies": {
    "@types/node": "^24.12.2",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2"
  }
}
```

Create `dagger/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 3: Run helper tests and confirm they fail**

Run:

```bash
cd dagger
npm install
npm test
```

Expected: FAIL because `src/release-config.ts` does not exist.

- [ ] **Step 4: Implement helper functions**

Create `dagger/src/release-config.ts`:

```ts
export const releaseServices = [
  "control-plane",
  "web",
  "agent-dialog",
] as const;

export type ReleaseService = (typeof releaseServices)[number];

const allowedServicesText = "control-plane, web, agent-dialog, all";

export function parseServices(input?: string): ReleaseService[] {
  if (input === undefined || input.trim() === "" || input.trim() === "all") {
    return [...releaseServices];
  }

  const seen = new Set<ReleaseService>();
  const selected: ReleaseService[] = [];

  for (const rawService of input.split(",")) {
    const service = rawService.trim();
    if (!isReleaseService(service)) {
      throw new Error(
        `Unknown service "${service}". Allowed values: ${allowedServicesText}`,
      );
    }
    if (!seen.has(service)) {
      seen.add(service);
      selected.push(service);
    }
  }

  return selected;
}

export function isReleaseService(value: string): value is ReleaseService {
  return (releaseServices as readonly string[]).includes(value);
}

export function shortShaTag(gitSha: string): string {
  const normalized = gitSha.trim();
  if (normalized.length < 7) {
    throw new Error("gitSha must contain at least 7 characters");
  }
  return `local-k8s-${normalized.slice(0, 7)}`;
}

export function imageRef(
  registry: string,
  namespace: string,
  repository: string,
  tag: string,
): string {
  return `${trimSlashes(registry)}/${trimSlashes(namespace)}/${repository}:${tag}`;
}

function trimSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}
```

- [ ] **Step 5: Run helper tests and typecheck**

Run:

```bash
cd dagger
npm test
npm run typecheck
```

Expected: PASS for all helper tests and TypeScript typecheck.

- [ ] **Step 6: Commit helper scaffold**

Run:

```bash
git add dagger.json dagger/package.json dagger/tsconfig.json dagger/src/release-config.ts dagger/src/release-config.test.ts
git commit -m "feat: scaffold dagger release helpers"
```

Expected: commit succeeds.

---

### Task 2: Dagger Build Functions For Service Images

**Files:**
- Create: `dagger/src/index.ts`
- Modify: `dagger/src/release-config.ts`
- Test: `dagger/src/release-config.test.ts`

- [ ] **Step 1: Extend helper tests for image repositories**

Append to `dagger/src/release-config.test.ts`:

```ts
import { repositoryForService } from "./release-config.ts";

test("repositoryForService maps release service names", () => {
  assert.equal(repositoryForService("control-plane"), "control-plane");
  assert.equal(repositoryForService("web"), "web");
  assert.equal(repositoryForService("agent-dialog"), "agent-dialog");
});
```

- [ ] **Step 2: Run tests and confirm the new test fails**

Run:

```bash
cd dagger
npm test
```

Expected: FAIL because `repositoryForService` is not exported.

- [ ] **Step 3: Add repository helper**

Append to `dagger/src/release-config.ts`:

```ts
export function repositoryForService(service: ReleaseService): string {
  return service;
}
```

- [ ] **Step 4: Create the Dagger object**

Create `dagger/src/index.ts`:

```ts
import {
  dag,
  Container,
  Directory,
  object,
  func,
} from "@dagger.io/dagger";

import {
  imageRef,
  parseServices,
  repositoryForService,
  shortShaTag,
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
    return dag
      .container()
      .from(imageRef(registry, namespace, "opensandbox-code-interpreter", "v1.0.2"))
      .withWorkdir("/opt/vibe-work/agent-dialog")
      .withEnvVariable("npm_config_registry", npmRegistry)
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
    return this.buildAgentDialogToolchainImage(registry, namespace)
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
}
```

- [ ] **Step 5: Run local Dagger module typecheck**

Run:

```bash
cd dagger
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Run Dagger function listing**

Run:

```bash
dagger functions
```

Expected: output includes `test`, `build-control-plane-image`, `build-web-image`, `build-agent-dialog-toolchain-image`, and `build-agent-dialog-image`.

- [ ] **Step 7: Commit build functions**

Run:

```bash
git add dagger/src/index.ts dagger/src/release-config.ts dagger/src/release-config.test.ts
git commit -m "feat: add dagger service image builders"
```

Expected: commit succeeds.

---

### Task 3: Agent Dialog Base Image Publish And Selective Release

**Files:**
- Modify: `dagger/src/index.ts`
- Modify: `dagger/src/release-config.ts`
- Test: `dagger/src/release-config.test.ts`

- [ ] **Step 1: Add selective services tests**

Append to `dagger/src/release-config.test.ts`:

```ts
import { shouldRelease } from "./release-config.ts";

test("shouldRelease matches selected services", () => {
  assert.equal(shouldRelease("agent-dialog", ["agent-dialog"]), true);
  assert.equal(shouldRelease("web", ["agent-dialog"]), false);
  assert.equal(shouldRelease("control-plane", ["control-plane", "web"]), true);
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run:

```bash
cd dagger
npm test
```

Expected: FAIL because `shouldRelease` is not exported.

- [ ] **Step 3: Implement `shouldRelease`**

Append to `dagger/src/release-config.ts`:

```ts
export function shouldRelease(
  service: ReleaseService,
  selectedServices: ReleaseService[],
): boolean {
  return selectedServices.includes(service);
}
```

- [ ] **Step 4: Add publish functions to `dagger/src/index.ts`**

Add these public methods inside `VibeWork`:

```ts
  @func()
  async publishAgentDialogBaseImages(
    registry: string,
    namespace: string,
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
      .from("sandbox-registry.cn-zhangjiakou.cr.aliyuncs.com/opensandbox/code-interpreter:v1.0.2")
      .publish(mirroredBase);

    const toolchainDigest = await this
      .buildAgentDialogToolchainImage(registry, namespace)
      .publish(toolchain);

    return [`${mirroredBase}@${baseDigest}`, `${toolchain}@${toolchainDigest}`].join("\n");
  }

  @func()
  async publishLocalK8s(
    source: Directory,
    registry: string,
    namespace: string,
    tag: string,
    services = "all",
  ): Promise<string> {
    const selected = parseServices(services);
    const published: string[] = [];

    for (const service of selected) {
      const image = imageRef(registry, namespace, repositoryForService(service), tag);
      const digest = await this.buildServiceImage(source, registry, namespace, service)
        .publish(image);
      published.push(`${image}@${digest}`);
    }

    return published.join("\n");
  }

  private buildServiceImage(
    source: Directory,
    registry: string,
    namespace: string,
    service: ReleaseService,
  ): Container {
    if (service === "control-plane") {
      return this.buildControlPlaneImage(source);
    }
    if (service === "web") {
      return this.buildWebImage(source);
    }
    return this.buildAgentDialogImage(source, registry, namespace);
  }
```

- [ ] **Step 5: Run typecheck and function listing**

Run:

```bash
cd dagger
npm test
npm run typecheck
cd ..
dagger functions
```

Expected: PASS, and function list includes `publish-agent-dialog-base-images` and `publish-local-k8s`.

- [ ] **Step 6: Commit selective publish**

Run:

```bash
git add dagger/src/index.ts dagger/src/release-config.ts dagger/src/release-config.test.ts
git commit -m "feat: support selective dagger image publish"
```

Expected: commit succeeds.

---

### Task 4: GitOps Layout And Promotion Script

**Files:**
- Create: `deploy/gitops/local-k8s/application.template.yaml`
- Create: `deploy/gitops/local-k8s/k8s/namespace.yaml`
- Create: `deploy/gitops/local-k8s/k8s/opensandbox-values.yaml`
- Create: `deploy/gitops/local-k8s/k8s/postgres.yaml`
- Create: `deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml`
- Create: `deploy/gitops/local-k8s/k8s/control-plane.yaml`
- Create: `deploy/gitops/local-k8s/k8s/web.yaml`
- Create: `deploy/gitops/local-k8s/k8s/kustomization.yaml`
- Create: `deploy/local-k8s/promote-images.sh`
- Modify: `dagger/src/index.ts`

- [ ] **Step 1: Copy existing local K8s manifests into GitOps path**

Run:

```bash
mkdir -p deploy/gitops/local-k8s/k8s
cp deploy/local-k8s/k8s/namespace.yaml deploy/gitops/local-k8s/k8s/namespace.yaml
cp deploy/local-k8s/k8s/postgres.yaml deploy/gitops/local-k8s/k8s/postgres.yaml
cp deploy/local-k8s/k8s/control-plane-configmap.yaml deploy/gitops/local-k8s/k8s/control-plane-configmap.yaml
cp deploy/local-k8s/k8s/control-plane.yaml deploy/gitops/local-k8s/k8s/control-plane.yaml
cp deploy/local-k8s/k8s/web.yaml deploy/gitops/local-k8s/k8s/web.yaml
cp deploy/local-k8s/k8s/opensandbox-values.yaml deploy/gitops/local-k8s/k8s/opensandbox-values.yaml
```

Expected: files exist under `deploy/gitops/local-k8s/k8s`.

- [ ] **Step 2: Replace stable image names in GitOps manifests**

Modify `deploy/gitops/local-k8s/k8s/control-plane.yaml` container image:

```yaml
image: vibe-work-control-plane:local
```

Modify `deploy/gitops/local-k8s/k8s/web.yaml` container image:

```yaml
image: vibe-work-web:local
```

- [ ] **Step 3: Add Kustomize image overrides**

Create `deploy/gitops/local-k8s/k8s/kustomization.yaml`:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - namespace.yaml
  - postgres.yaml
  - control-plane-configmap.yaml
  - control-plane.yaml
  - web.yaml
images:
  - name: vibe-work-control-plane
    newName: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/control-plane
    newTag: local-k8s-bootstrap
  - name: vibe-work-web
    newName: crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com/yangyongxiang/web
    newTag: local-k8s-bootstrap
```

- [ ] **Step 4: Create Application template**

Create `deploy/gitops/local-k8s/application.template.yaml`:

```yaml
apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: vibe-work-local-k8s
  namespace: argocd
spec:
  project: default
  source:
    repoURL: ${VIBE_WORK_GIT_REMOTE_URL}
    targetRevision: ${VIBE_WORK_GIT_TARGET_REVISION}
    path: deploy/gitops/local-k8s/k8s
  destination:
    server: https://kubernetes.default.svc
    namespace: vibe-work
  syncPolicy:
    automated:
      prune: true
      selfHeal: true
    syncOptions:
      - CreateNamespace=true
```

- [ ] **Step 5: Create structured image promotion script**

Create `deploy/local-k8s/promote-images.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
GITOPS_DIR="${ROOT_DIR}/deploy/gitops/local-k8s/k8s"

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_NAMESPACE:?ACR_NAMESPACE is required}"
: "${IMAGE_TAG:?IMAGE_TAG is required}"

SERVICES="${SERVICES:-all}"

require_tool() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "$1 is required" >&2
    exit 2
  fi
}

require_tool kustomize
require_tool yq

cd "${GITOPS_DIR}"

set_image() {
  local logical_name="$1"
  local repository="$2"
  kustomize edit set image "${logical_name}=${ACR_REGISTRY}/${ACR_NAMESPACE}/${repository}:${IMAGE_TAG}"
}

case ",${SERVICES}," in
  *,all,*)
    set_image vibe-work-control-plane control-plane
    set_image vibe-work-web web
    yq -i '.data.AGENT_DIALOG_IMAGE = strenv(ACR_REGISTRY) + "/" + strenv(ACR_NAMESPACE) + "/agent-dialog:" + strenv(IMAGE_TAG)' control-plane-configmap.yaml
    ;;
  *,control-plane,*)
    set_image vibe-work-control-plane control-plane
    ;;
esac

case ",${SERVICES}," in
  *,web,*)
    set_image vibe-work-web web
    ;;
esac

case ",${SERVICES}," in
  *,agent-dialog,*)
    yq -i '.data.AGENT_DIALOG_IMAGE = strenv(ACR_REGISTRY) + "/" + strenv(ACR_NAMESPACE) + "/agent-dialog:" + strenv(IMAGE_TAG)' control-plane-configmap.yaml
    ;;
esac
```

Run:

```bash
chmod +x deploy/local-k8s/promote-images.sh
```

- [ ] **Step 6: Wire Dagger promote function to the script**

Add to `dagger/src/index.ts`:

```ts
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
      .withDirectory("/workspace", source, { exclude: this.excludedPaths() })
      .withWorkdir("/workspace")
      .withExec(["apk", "add", "--no-cache", "bash", "git", "kustomize", "yq"])
      .withEnvVariable("ACR_REGISTRY", registry)
      .withEnvVariable("ACR_NAMESPACE", namespace)
      .withEnvVariable("IMAGE_TAG", tag)
      .withEnvVariable("SERVICES", services)
      .withExec(["bash", "deploy/local-k8s/promote-images.sh"]);

    if (!commit) {
      return await workspace.withExec(["git", "diff", "--", "deploy/gitops/local-k8s"]).stdout();
    }

    return await workspace
      .withExec(["git", "add", "deploy/gitops/local-k8s"])
      .withExec(["git", "commit", "-m", `chore: promote local k8s ${services} ${tag}`])
      .stdout();
  }
```

- [ ] **Step 7: Verify Kustomize render**

Run:

```bash
kubectl kustomize deploy/gitops/local-k8s/k8s
```

Expected: rendered YAML includes Namespace, PostgreSQL, control-plane, and web resources.

- [ ] **Step 8: Commit GitOps layout**

Run:

```bash
git add deploy/gitops deploy/local-k8s/promote-images.sh dagger/src/index.ts
git commit -m "feat: add local k8s gitops promotion"
```

Expected: commit succeeds.

---

### Task 5: Local Bootstrap Scripts And Legacy Entry Removal

**Files:**
- Create: `deploy/local-k8s/bootstrap-argocd.sh`
- Create: `deploy/local-k8s/README.md`
- Modify: `deploy/local-k8s/create-secrets.sh`
- Modify: `deploy/local-k8s/install-opensandbox.sh`
- Modify: `deploy/local-k8s/build-push-images.sh`
- Modify: `deploy/local-k8s/apply.sh`

- [ ] **Step 1: Tighten `create-secrets.sh` no-file-secret behavior**

Keep `deploy/local-k8s/create-secrets.sh` using this pattern:

```bash
kubectl -n "${NAMESPACE}" create secret generic vibe-work-control-plane-secret \
  --from-literal=CONTROL_PLANE_DB_PASSWORD="${CONTROL_PLANE_DB_PASSWORD}" \
  --from-literal=OPEN_SANDBOX_API_KEY="${OPEN_SANDBOX_API_KEY:-}" \
  --from-literal=VIBE_WORK_LLM_GATEWAY_API_KEY="${VIBE_WORK_LLM_GATEWAY_API_KEY}" \
  --from-literal=AGENT_DIALOG_TOKEN="${AGENT_DIALOG_TOKEN:-}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET}" \
  --dry-run=client -o yaml | kubectl apply -f -
```

Run:

```bash
bash -n deploy/local-k8s/create-secrets.sh
```

Expected: syntax check passes.

- [ ] **Step 2: Update OpenSandbox values path**

Modify `deploy/local-k8s/install-opensandbox.sh` Helm command to read:

```bash
  -f "${ROOT_DIR}/deploy/gitops/local-k8s/k8s/opensandbox-values.yaml"
```

Run:

```bash
bash -n deploy/local-k8s/install-opensandbox.sh
```

Expected: syntax check passes.

- [ ] **Step 3: Create Argo CD bootstrap script**

Create `deploy/local-k8s/bootstrap-argocd.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TEMPLATE="${ROOT_DIR}/deploy/gitops/local-k8s/application.template.yaml"
CONTEXT="${LOCAL_K8S_CONTEXT:-docker-desktop}"

current_context="$(kubectl config current-context)"
if [[ "${current_context}" != "${CONTEXT}" ]]; then
  echo "Expected kubectl context ${CONTEXT}, got ${current_context}" >&2
  exit 2
fi

remote_url="${VIBE_WORK_GIT_REMOTE_URL:-$(git -C "${ROOT_DIR}" config --get remote.origin.url || true)}"
target_revision="${VIBE_WORK_GIT_TARGET_REVISION:-$(git -C "${ROOT_DIR}" rev-parse --abbrev-ref HEAD)}"

if [[ -z "${remote_url}" ]]; then
  echo "VIBE_WORK_GIT_REMOTE_URL or git remote origin is required" >&2
  exit 2
fi

kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -

if ! kubectl -n argocd get deployment argocd-server >/dev/null 2>&1; then
  kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
fi

kubectl -n argocd rollout status deployment/argocd-server --timeout=240s
kubectl -n argocd rollout status deployment/argocd-repo-server --timeout=240s
kubectl -n argocd rollout status deployment/argocd-application-controller --timeout=240s

rendered="$(mktemp "${TMPDIR:-/tmp}/vibe-work-argocd-app.XXXXXX.yaml")"
trap 'rm -f "${rendered}"' EXIT

VIBE_WORK_GIT_REMOTE_URL="${remote_url}" \
VIBE_WORK_GIT_TARGET_REVISION="${target_revision}" \
envsubst < "${TEMPLATE}" > "${rendered}"

if grep -q '\${' "${rendered}"; then
  echo "Rendered Argo CD Application still contains template variables" >&2
  exit 2
fi

kubectl apply -f "${rendered}"
kubectl -n argocd get application vibe-work-local-k8s
```

Run:

```bash
chmod +x deploy/local-k8s/bootstrap-argocd.sh
bash -n deploy/local-k8s/bootstrap-argocd.sh
```

Expected: syntax check passes.

- [ ] **Step 4: Replace old direct deployment scripts with guard messages**

Replace `deploy/local-k8s/build-push-images.sh` with:

```bash
#!/usr/bin/env bash
set -euo pipefail

cat >&2 <<'MESSAGE'
build-push-images.sh has been retired.
Use Dagger instead:
  dagger call release-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --services=agent-dialog --commit=true
MESSAGE

exit 2
```

Replace `deploy/local-k8s/apply.sh` with:

```bash
#!/usr/bin/env bash
set -euo pipefail

cat >&2 <<'MESSAGE'
apply.sh has been retired.
Use Argo CD GitOps instead:
  ./deploy/local-k8s/bootstrap-argocd.sh
MESSAGE

exit 2
```

- [ ] **Step 5: Create local K8s README**

Create `deploy/local-k8s/README.md`:

```markdown
# local-k8s GitOps 辅助脚本

本目录只保留本地平台准备和验收脚本。应用镜像构建由 Dagger 负责，应用资源同步由 Argo CD 负责。

首次初始化顺序：

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
dagger call release-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --services=all --commit=true
git push
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

只发布 agent-dialog：

```bash
dagger call release-local-k8s --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --services=agent-dialog --commit=true
git push
./deploy/local-k8s/smoke.sh
```

真实密钥只写入本地 `.env.*`，由 `create-secrets.sh` 注入当前 Kubernetes 集群，不提交到 Git。
```

- [ ] **Step 6: Run script syntax checks**

Run:

```bash
bash -n deploy/local-k8s/*.sh
```

Expected: all local K8s shell scripts pass syntax checks.

- [ ] **Step 7: Commit local scripts**

Run:

```bash
git add deploy/local-k8s
git commit -m "feat: add local k8s argocd bootstrap scripts"
```

Expected: commit succeeds.

---

### Task 6: Retire Dockerfiles And Update Documentation

**Files:**
- Delete: `deploy/control-plane.Dockerfile`
- Delete: `deploy/web.Dockerfile`
- Delete: `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`
- Modify: `README.md`
- Modify: `docs/runbooks/local-k8s-aliyun-deploy.md`
- Modify: `docs/runbooks/smoke-tests.md`
- Modify: `docs/runbooks/sandbox-preprod-deploy.md`
- Modify: `docs/.ai/doc-index.yaml`
- Modify: `docs/.ai/module-index.yaml`

- [ ] **Step 1: Delete retired local Dockerfiles**

Run:

```bash
rm deploy/control-plane.Dockerfile
rm deploy/web.Dockerfile
rm deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile
```

Expected: files are removed from the working tree.

- [ ] **Step 2: Update README plan index**

Add this entry near the existing plan list in `README.md`:

```markdown
- `docs/superpowers/plans/2026-05-19-local-k8s-dagger-argocd-gitops-plan.md`：Local K8s Dagger + Argo CD GitOps 实施计划，覆盖 Dagger 原生镜像构建、agent-dialog 三层镜像、同仓库 GitOps、Argo CD bootstrap 和本地 Secret 注入。
```

- [ ] **Step 3: Replace local K8s runbook commands**

In `docs/runbooks/local-k8s-aliyun-deploy.md`, replace the old command sequence with:

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
dagger call publish-agent-dialog-base-images \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}"
dagger call release-local-k8s \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --services=all \
  --commit=true
git push
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

Add the selective release example:

```bash
dagger call release-local-k8s \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --services=agent-dialog \
  --commit=true
git push
./deploy/local-k8s/smoke.sh
```

- [ ] **Step 4: Update smoke and preprod docs**

In `docs/runbooks/smoke-tests.md`, replace local K8s Dockerfile build instructions with:

```bash
dagger call release-local-k8s \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --services=agent-dialog \
  --commit=true
```

In `docs/runbooks/sandbox-preprod-deploy.md`, keep server01-specific deployment notes, but remove instructions that tell local K8s users to build `deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile`.

- [ ] **Step 5: Update AI indexes**

In `docs/.ai/module-index.yaml`, add `dagger` and `deploy/gitops/local-k8s` to related support paths for the three modules:

```yaml
related_support_paths:
  - dagger
  - deploy/gitops/local-k8s
  - deploy/local-k8s
```

In `docs/.ai/doc-index.yaml`, make sure `docs/runbooks/local-k8s-aliyun-deploy.md` remains under `runbooks`.

- [ ] **Step 6: Search for retired local Dockerfile references**

Run:

```bash
rg -n "deploy/control-plane\\.Dockerfile|deploy/web\\.Dockerfile|deploy/opensandbox/agent-dialog-code-interpreter\\.Dockerfile|build-push-images\\.sh|deploy/local-k8s/apply\\.sh" README.md docs deploy -g '!deploy/server01-k8s/**' -g '!deploy/zadig/**'
```

Expected: no references remain for local K8s. References under server01 or Zadig are ignored for this phase.

- [ ] **Step 7: Commit documentation and cleanup**

Run:

```bash
git add README.md docs deploy
git commit -m "docs: update local k8s dagger gitops runbooks"
```

Expected: commit succeeds.

---

### Task 7: End-To-End Verification

**Files:**
- No new files.
- Verify: `dagger`, `deploy/gitops/local-k8s`, `deploy/local-k8s`, `docs/runbooks`

- [ ] **Step 1: Run Dagger helper tests and typecheck**

Run:

```bash
cd dagger
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 2: Run Dagger function discovery**

Run:

```bash
dagger functions
```

Expected: output includes:

```text
build-agent-dialog-image
build-agent-dialog-toolchain-image
build-control-plane-image
build-web-image
promote-local-k8s
publish-agent-dialog-base-images
publish-local-k8s
test
```

- [ ] **Step 3: Run service-selective promote dry run**

Run:

```bash
IMAGE_TAG=local-k8s-test \
ACR_REGISTRY=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com \
ACR_NAMESPACE=yangyongxiang \
SERVICES=agent-dialog \
./deploy/local-k8s/promote-images.sh
git diff -- deploy/gitops/local-k8s/k8s
git checkout -- deploy/gitops/local-k8s/k8s
```

Expected: diff only changes `AGENT_DIALOG_IMAGE`.

- [ ] **Step 4: Render GitOps manifests**

Run:

```bash
kubectl kustomize deploy/gitops/local-k8s/k8s >/tmp/vibe-work-local-k8s-rendered.yaml
rg -n "vibe-work-control-plane-secret|vibe-work-image-pull|vibe-work-control-plane|vibe-work-web" /tmp/vibe-work-local-k8s-rendered.yaml
```

Expected: rendered YAML includes secret references and image overrides.

- [ ] **Step 5: Run shell syntax checks**

Run:

```bash
bash -n deploy/local-k8s/*.sh
```

Expected: PASS.

- [ ] **Step 6: Run full local K8s smoke when credentials are available**

Run:

```bash
./deploy/local-k8s/create-secrets.sh
./deploy/local-k8s/install-opensandbox.sh
dagger call release-local-k8s \
  --registry="${ACR_REGISTRY}" \
  --namespace="${ACR_NAMESPACE}" \
  --services=agent-dialog \
  --commit=true
git push
./deploy/local-k8s/bootstrap-argocd.sh
./deploy/local-k8s/smoke.sh
```

Expected: Argo CD Application is `Synced/Healthy`, control-plane health check succeeds, and Web root returns HTTP 200 through port-forward.

- [ ] **Step 7: Final commit if verification required small fixes**

Run only if Step 1 through Step 6 produced follow-up fixes:

```bash
git add dagger deploy docs README.md
git commit -m "fix: stabilize local k8s dagger gitops verification"
```

Expected: commit succeeds or there are no changes to commit.

---

## Self-Review Checklist

- Spec coverage: Covers Dagger-native builds, agent-dialog three-layer image split, selective `services`, same-repo GitOps, Argo CD bootstrap, local `create-secrets.sh`, OpenSandbox values migration, Dockerfile retirement, and runbook updates.
- Placeholder scan: No open-ended placeholder text is required for execution; all variable values are named environment variables already used by the project or introduced in the spec.
- Type consistency: Service names are consistently `control-plane`, `web`, `agent-dialog`, and `all`; image repositories are consistently `control-plane`, `web`, `agent-dialog`, `opensandbox-code-interpreter`, and `agent-dialog-toolchain`.
