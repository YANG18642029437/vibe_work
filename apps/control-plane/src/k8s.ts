import { randomUUID } from "node:crypto";
import * as k8s from "@kubernetes/client-node";
import fetch, { Headers } from "node-fetch";
import type { RequestInit, Response } from "node-fetch";
import type { AppConfig } from "./config.js";
import { AppError } from "./errors.js";
import type { RuntimeRequestOptions } from "./runtime-client.js";
import type { SandboxRecord, SandboxStatus } from "./types.js";

const unwrapBody = <T>(response: T | { body: T }): T => {
  if (typeof response === "object" && response !== null && "body" in response) {
    return (response as { body: T }).body;
  }
  return response as T;
};

const isNotFound = (error: unknown): boolean => {
  if (error instanceof Error) {
    if (error.message.includes("HTTP-Code: 404") || error.message.includes("\"code\":404") || error.message.includes("NotFound")) {
      return true;
    }
  }
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const maybeError = error as {
    statusCode?: number;
    body?: { code?: number };
    response?: { statusCode?: number };
  };
  return (
    maybeError.statusCode === 404 ||
    maybeError.body?.code === 404 ||
    maybeError.response?.statusCode === 404
  );
};

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const parseRuntimeResponse = async <T>(response: Response): Promise<T> => {
  const raw = await response.text();
  let payload: unknown = {};
  if (raw.length > 0) {
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new AppError("RUNTIME_AGENT_ERROR", `runtime-agent returned non-json payload: ${raw.slice(0, 240)}`, 502);
    }
  }

  if (!response.ok) {
    const maybePayload = payload as {
      error?: {
        code?: string;
        message?: string;
      };
    };
    throw new AppError(
      maybePayload.error?.code ?? "RUNTIME_AGENT_ERROR",
      maybePayload.error?.message ?? response.statusText,
      response.status
    );
  }
  return payload as T;
};

export class K8sSandboxManager {
  private readonly kubeConfig: k8s.KubeConfig;
  private readonly coreApi: unknown;
  private namespaceReady = false;

  public constructor(private readonly config: AppConfig) {
    this.kubeConfig = new k8s.KubeConfig();
    this.kubeConfig.loadFromDefault();
    this.coreApi = this.kubeConfig.makeApiClient(k8s.CoreV1Api);
  }

  public async createSandbox(image?: string, ttlSeconds?: number): Promise<SandboxRecord> {
    await this.ensureNamespaceExists();

    const sandboxId = randomUUID().split("-")[0] ?? randomUUID().replaceAll("-", "");
    const podName = `sandbox-${sandboxId}`;
    const serviceName = `sandbox-${sandboxId}`;
    const runtimeImage = image ?? this.config.defaultRuntimeImage;
    const resolvedTTL = ttlSeconds ?? this.config.defaultTTLSeconds;

    const podManifest = this.buildPodManifest(podName, sandboxId, runtimeImage, resolvedTTL);
    await this.callApi("createNamespacedPod", { namespace: this.config.namespace, body: podManifest }, [this.config.namespace, podManifest]);

    const serviceManifest = this.buildServiceManifest(serviceName, sandboxId);
    await this.callApi(
      "createNamespacedService",
      { namespace: this.config.namespace, body: serviceManifest },
      [this.config.namespace, serviceManifest]
    );

    const record: SandboxRecord = {
      sandboxId,
      podName,
      serviceName,
      namespace: this.config.namespace,
      image: runtimeImage,
      createdAt: new Date().toISOString(),
      ttlSeconds: resolvedTTL
    };

    try {
      await this.waitRuntimeReady(record);
      return record;
    } catch (error) {
      try {
        await this.deleteSandbox(record);
      } catch (cleanupError) {
        throw new AppError(
          "SANDBOX_CREATE_FAILED",
          `sandbox readiness failed and cleanup failed: ${String(error)}; cleanup error: ${String(cleanupError)}`,
          500
        );
      }
      throw error;
    }
  }

  public async readSandboxStatus(record: SandboxRecord): Promise<SandboxStatus> {
    const pod = await this.readPod(record);
    return {
      sandboxId: record.sandboxId,
      podName: record.podName,
      serviceName: record.serviceName,
      namespace: record.namespace,
      phase: pod.status?.phase ?? "Unknown",
      podIP: pod.status?.podIP ?? null,
      nodePort: null,
      nodeName: pod.spec?.nodeName ?? null,
      createdAt: record.createdAt,
      image: record.image,
      ttlSeconds: record.ttlSeconds
    };
  }

  public async callRuntime<T>(
    record: SandboxRecord,
    path: string,
    options: RuntimeRequestOptions
  ): Promise<T> {
    const candidatePaths = this.buildRuntimeProxyPaths(record, path);
    let lastError: unknown;

    for (const proxyPath of candidatePaths) {
      try {
        return await this.callRuntimeByProxyPath<T>(proxyPath, options);
      } catch (error) {
        lastError = error;
        if (!this.shouldRetryProxyPath(error)) {
          throw error;
        }
      }
    }

    throw new AppError(
      "RUNTIME_AGENT_UNAVAILABLE",
      `runtime-agent proxy unavailable after retries: ${String(lastError)}`,
      503
    );
  }

  public async deleteSandbox(record: SandboxRecord): Promise<void> {
    try {
      await this.callApi(
        "deleteNamespacedService",
        { name: record.serviceName, namespace: record.namespace },
        [record.serviceName, record.namespace]
      );
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
    }

    try {
      await this.callApi(
        "deleteNamespacedPod",
        { name: record.podName, namespace: record.namespace },
        [record.podName, record.namespace]
      );
    } catch (error) {
      if (isNotFound(error)) {
        return;
      }
      throw error;
    }
  }

  private async waitRuntimeReady(record: SandboxRecord): Promise<void> {
    const deadline = Date.now() + this.config.sandboxReadyTimeoutMs;
    let lastError: unknown;

    while (Date.now() < deadline) {
      const pod = await this.readPod(record);
      const phase = pod.status?.phase ?? "Unknown";
      if (phase === "Failed" || phase === "Succeeded") {
        throw new AppError("SANDBOX_READY_TIMEOUT", `sandbox ended unexpectedly: ${phase}`, 500);
      }

      try {
        await this.callRuntime<{ status: string }>(record, "/healthz", {
          method: "GET",
          timeoutMs: this.config.sandboxPollIntervalMs
        });
        return;
      } catch (error) {
        lastError = error;
      }
      await sleep(this.config.sandboxPollIntervalMs);
    }

    throw new AppError(
      "SANDBOX_READY_TIMEOUT",
      `runtime-agent readiness timeout (${this.config.sandboxReadyTimeoutMs}ms): ${String(lastError)}`,
      504
    );
  }

  private async readPod(record: SandboxRecord): Promise<k8s.V1Pod> {
    const response = await this.callApi<k8s.V1Pod | { body: k8s.V1Pod }>(
      "readNamespacedPod",
      {
        name: record.podName,
        namespace: record.namespace
      },
      [record.podName, record.namespace]
    );
    return unwrapBody(response);
  }

  private buildRuntimeProxyPaths(record: SandboxRecord, path: string): string[] {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const podRefWithPort = `${record.podName}:${this.config.runtimePort}`;
    const serviceRefWithPortName = `${record.serviceName}:http`;

    return [
      `/api/v1/namespaces/${record.namespace}/pods/${podRefWithPort}/proxy${normalizedPath}`,
      `/api/v1/namespaces/${record.namespace}/pods/${record.podName}/proxy${normalizedPath}`,
      `/api/v1/namespaces/${record.namespace}/services/${serviceRefWithPortName}/proxy${normalizedPath}`,
      `/api/v1/namespaces/${record.namespace}/services/${record.serviceName}/proxy${normalizedPath}`
    ];
  }

  private shouldRetryProxyPath(error: unknown): boolean {
    if (error instanceof AppError) {
      return [404, 500, 502, 503, 504].includes(error.statusCode);
    }
    return true;
  }

  private async callRuntimeByProxyPath<T>(
    proxyPath: string,
    options: RuntimeRequestOptions
  ): Promise<T> {
    const cluster = this.kubeConfig.getCurrentCluster();
    if (!cluster?.server) {
      throw new AppError("K8S_API_ERROR", "current kube cluster server is not configured", 500);
    }

    const timeoutMs = options.timeoutMs ?? this.config.defaultExecTimeoutMs;
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const kubeRequestInit = await this.kubeConfig.applyToFetchOptions({});
      const headers = new Headers(kubeRequestInit.headers as HeadersInit | undefined);
      headers.set("accept", "application/json");
      if (options.body !== undefined) {
        headers.set("content-type", "application/json");
      }

      const requestInit: RequestInit = {
        ...kubeRequestInit,
        method: options.method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal
      };

      const response = await fetch(new URL(proxyPath, cluster.server).toString(), requestInit);
      return parseRuntimeResponse<T>(response);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new AppError("RUNTIME_AGENT_TIMEOUT", `runtime-agent request timeout (${timeoutMs}ms)`, 504);
      }
      throw error;
    } finally {
      clearTimeout(timeoutHandle);
    }
  }

  private async ensureNamespaceExists(): Promise<void> {
    if (this.namespaceReady) {
      return;
    }

    try {
      await this.callApi("readNamespace", { name: this.config.namespace }, [this.config.namespace]);
      this.namespaceReady = true;
      return;
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
    }

    const namespaceManifest: k8s.V1Namespace = {
      metadata: {
        name: this.config.namespace
      }
    };
    await this.callApi("createNamespace", { body: namespaceManifest }, [namespaceManifest]);
    this.namespaceReady = true;
  }

  private async callApi<T>(
    methodName: string,
    structuredArgs: Record<string, unknown>,
    legacyArgs: unknown[]
  ): Promise<T> {
    const api = this.coreApi as Record<string, unknown>;
    const method = api[methodName];
    if (typeof method !== "function") {
      throw new AppError("K8S_API_ERROR", `unsupported k8s method: ${methodName}`, 500);
    }
    const fn = method as (...args: unknown[]) => Promise<T>;
    if (legacyArgs.length > 0) {
      try {
        return await fn.call(this.coreApi, ...legacyArgs);
      } catch {
        return fn.call(this.coreApi, structuredArgs);
      }
    }
    return fn.call(this.coreApi, structuredArgs);
  }

  private buildPodManifest(
    podName: string,
    sandboxId: string,
    image: string,
    ttlSeconds: number
  ): k8s.V1Pod {
    return {
      metadata: {
        name: podName,
        namespace: this.config.namespace,
        labels: {
          app: "vibe-work-sandbox",
          sandboxId
        },
        annotations: {
          "vibe-work/ttl-seconds": String(ttlSeconds)
        }
      },
      spec: {
        restartPolicy: "Never",
        automountServiceAccountToken: false,
        terminationGracePeriodSeconds: 0,
        securityContext: {
          runAsNonRoot: true,
          runAsUser: 10001
        },
        containers: [
          {
            name: "runtime-agent",
            image,
            imagePullPolicy: "IfNotPresent",
            ports: [
              {
                containerPort: this.config.runtimePort
              }
            ],
            env: [
              {
                name: "RUNTIME_AGENT_PORT",
                value: String(this.config.runtimePort)
              }
            ],
            securityContext: {
              runAsNonRoot: true,
              runAsUser: 10001,
              allowPrivilegeEscalation: false
            },
            volumeMounts: [
              {
                name: "workspace",
                mountPath: "/workspace"
              }
            ]
          }
        ],
        volumes: [
          {
            name: "workspace",
            emptyDir: {}
          }
        ]
      }
    };
  }

  private buildServiceManifest(serviceName: string, sandboxId: string): k8s.V1Service {
    return {
      metadata: {
        name: serviceName,
        namespace: this.config.namespace,
        labels: {
          app: "vibe-work-sandbox",
          sandboxId
        }
      },
      spec: {
        selector: {
          sandboxId
        },
        ports: [
          {
            name: "http",
            protocol: "TCP",
            port: this.config.runtimePort,
            targetPort: this.config.runtimePort
          }
        ]
      }
    };
  }
}
