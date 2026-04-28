package com.vibework.controlplane.k8s;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.config.VibeWorkProperties;
import com.vibework.controlplane.domain.entity.SandboxEntity;
import com.vibework.controlplane.exception.AppException;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.support.ProcessRunner;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class KubectlSandboxGateway implements SandboxGateway {

    private final VibeWorkProperties properties;
    private final ProcessRunner processRunner;
    private final ObjectMapper objectMapper;
    private boolean namespaceReady = false;

    @Override
    public SandboxEntity createSandbox(String image, Integer ttlSeconds) {
        ensureNamespaceExists();
        String sandboxId = UUID.randomUUID().toString().split("-")[0];
        String podName = "sandbox-" + sandboxId;
        String serviceName = "sandbox-" + sandboxId;
        String runtimeImage = image == null || image.isBlank() ? properties.getDefaultRuntimeImage() : image;
        int resolvedTtl = ttlSeconds == null ? properties.getDefaultTtlSeconds() : ttlSeconds;

        runOrThrow(
            List.of(
                properties.getKubectlBinary(),
                "-n", properties.getNamespace(),
                "run", podName,
                "--image=" + runtimeImage,
                "--restart=Never",
                "--labels=app=vibe-work-sandbox,sandbox-id=" + sandboxId,
                "--port=" + properties.getRuntimePort(),
                "--env=RUNTIME_AGENT_PORT=" + properties.getRuntimePort(),
                "--env=WORKSPACE_ROOT=/workspace"
            ),
            null,
            Duration.ofSeconds(30),
            "SANDBOX_CREATE_FAILED",
            500
        );

        try {
            runOrThrow(
                List.of(
                    properties.getKubectlBinary(),
                    "-n", properties.getNamespace(),
                    "expose", "pod", podName,
                    "--name", serviceName,
                    "--port", String.valueOf(properties.getRuntimePort()),
                    "--target-port", String.valueOf(properties.getRuntimePort())
                ),
                null,
                Duration.ofSeconds(30),
                "SANDBOX_CREATE_FAILED",
                500
            );
        } catch (RuntimeException exception) {
            deleteSandboxQuietly(properties.getNamespace(), podName, serviceName);
            throw exception;
        }

        SandboxEntity sandbox = new SandboxEntity();
        sandbox.setSandboxId(sandboxId);
        sandbox.setPodName(podName);
        sandbox.setServiceName(serviceName);
        sandbox.setNamespace(properties.getNamespace());
        sandbox.setImage(runtimeImage);
        sandbox.setCreatedAt(Instant.now());
        sandbox.setTtlSeconds(resolvedTtl);

        try {
            waitRuntimeReady(sandbox);
        } catch (RuntimeException exception) {
            deleteSandboxQuietly(sandbox.getNamespace(), sandbox.getPodName(), sandbox.getServiceName());
            throw exception;
        }
        return sandbox;
    }

    @Override
    public Map<String, Object> readSandboxStatus(SandboxEntity sandbox) {
        JsonNode pod = readPod(sandbox);
        String phase = pod.path("status").path("phase").asText("Unknown");
        String podIp = pod.path("status").path("podIP").isMissingNode() ? null : pod.path("status").path("podIP").asText(null);
        String nodeName = pod.path("spec").path("nodeName").isMissingNode() ? null : pod.path("spec").path("nodeName").asText(null);
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("sandboxId", sandbox.getSandboxId());
        status.put("podName", sandbox.getPodName());
        status.put("serviceName", sandbox.getServiceName());
        status.put("namespace", sandbox.getNamespace());
        status.put("phase", phase);
        status.put("podIP", podIp);
        status.put("nodePort", null);
        status.put("nodeName", nodeName);
        status.put("createdAt", sandbox.getCreatedAt().toString());
        status.put("image", sandbox.getImage());
        status.put("ttlSeconds", sandbox.getTtlSeconds());
        return status;
    }

    @Override
    public void deleteSandbox(SandboxEntity sandbox) {
        deleteSandboxQuietly(sandbox.getNamespace(), sandbox.getPodName(), sandbox.getServiceName());
    }

    @Override
    public JsonNode callRuntime(SandboxEntity sandbox, String path, String method, Integer timeoutMs, Object body) {
        int resolvedTimeoutMs = timeoutMs == null ? properties.getDefaultExecTimeoutMs() : timeoutMs;
        List<String> candidates = buildRuntimeProxyPaths(sandbox, path);
        RuntimeException lastError = null;
        for (String candidate : candidates) {
            try {
                return callRuntimeByProxyPath(candidate, method, resolvedTimeoutMs, body);
            } catch (RuntimeException exception) {
                lastError = exception;
            }
        }
        throw new AppException(
            "RUNTIME_AGENT_UNAVAILABLE",
            "runtime-agent proxy unavailable: " + (lastError == null ? "unknown" : lastError.getMessage()),
            503
        );
    }

    private void ensureNamespaceExists() {
        if (namespaceReady) {
            return;
        }
        ProcessRunner.ProcessResult result = processRunner.run(
            List.of(properties.getKubectlBinary(), "get", "namespace", properties.getNamespace(), "-o", "name"),
            null,
            Duration.ofSeconds(10)
        );
        if (result.exitCode() != 0) {
            runOrThrow(
                List.of(properties.getKubectlBinary(), "create", "namespace", properties.getNamespace()),
                null,
                Duration.ofSeconds(20),
                "K8S_NAMESPACE_CREATE_FAILED",
                500
            );
        }
        namespaceReady = true;
    }

    private void waitRuntimeReady(SandboxEntity sandbox) {
        long deadline = System.currentTimeMillis() + properties.getSandboxReadyTimeoutMs();
        RuntimeException lastError = null;
        while (System.currentTimeMillis() < deadline) {
            JsonNode pod = readPod(sandbox);
            String phase = pod.path("status").path("phase").asText("Unknown");
            if ("Failed".equalsIgnoreCase(phase) || "Succeeded".equalsIgnoreCase(phase)) {
                throw new AppException("SANDBOX_READY_TIMEOUT", "sandbox ended unexpectedly: " + phase, 500);
            }
            try {
                callRuntime(sandbox, "/healthz", "GET", properties.getSandboxPollIntervalMs(), null);
                return;
            } catch (RuntimeException exception) {
                lastError = exception;
            }
            try {
                Thread.sleep(properties.getSandboxPollIntervalMs());
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw new AppException("SANDBOX_READY_TIMEOUT", exception.getMessage(), 500);
            }
        }
        throw new AppException(
            "SANDBOX_READY_TIMEOUT",
            "runtime-agent readiness timeout: " + (lastError == null ? "unknown" : lastError.getMessage()),
            504
        );
    }

    private JsonNode readPod(SandboxEntity sandbox) {
        ProcessRunner.ProcessResult result = processRunner.run(
            List.of(
                properties.getKubectlBinary(),
                "-n", sandbox.getNamespace(),
                "get", "pod", sandbox.getPodName(),
                "-o", "json"
            ),
            null,
            Duration.ofSeconds(10)
        );
        if (result.exitCode() != 0) {
            if (result.stderr().contains("NotFound")) {
                throw new AppException("SANDBOX_NOT_FOUND", "sandbox " + sandbox.getSandboxId() + " does not exist", 404);
            }
            throw new AppException("K8S_API_ERROR", result.stderr(), 500);
        }
        try {
            return objectMapper.readTree(result.stdout());
        } catch (Exception exception) {
            throw new AppException("K8S_API_ERROR", exception.getMessage(), 500);
        }
    }

    private JsonNode callRuntimeByProxyPath(String proxyPath, String method, int timeoutMs, Object body) {
        List<String> command = new ArrayList<>();
        command.add(properties.getKubectlBinary());
        if ("GET".equalsIgnoreCase(method)) {
            command.add("get");
            command.add("--raw=" + proxyPath);
            ProcessRunner.ProcessResult result = processRunner.run(command, null, Duration.ofMillis(timeoutMs));
            return parseRuntimeResult(result, "GET", proxyPath);
        }

        if ("POST".equalsIgnoreCase(method)) {
            command.add("create");
            command.add("--raw=" + proxyPath);
            command.add("-f");
            command.add("-");
            String bodyJson;
            try {
                bodyJson = body == null ? "{}" : objectMapper.writeValueAsString(body);
            } catch (Exception exception) {
                throw new AppException("RUNTIME_AGENT_ERROR", exception.getMessage(), 500);
            }
            ProcessRunner.ProcessResult result = processRunner.run(command, bodyJson, Duration.ofMillis(timeoutMs));
            return parseRuntimeResult(result, "POST", proxyPath);
        }

        throw new AppException("INVALID_REQUEST", "unsupported runtime method: " + method, 400);
    }

    private JsonNode parseRuntimeResult(ProcessRunner.ProcessResult result, String method, String path) {
        if (result.exitCode() != 0) {
            String message = result.stderr().isBlank() ? result.stdout() : result.stderr();
            if (message.contains("NotFound") || message.contains("404")) {
                throw new AppException("RUNTIME_AGENT_NOT_FOUND", method + " " + path + " " + message, 404);
            }
            throw new AppException("RUNTIME_AGENT_ERROR", method + " " + path + " " + message, 502);
        }
        try {
            return objectMapper.readTree(result.stdout());
        } catch (Exception exception) {
            throw new AppException("RUNTIME_AGENT_ERROR", "runtime-agent returned non-json payload", 502);
        }
    }

    private List<String> buildRuntimeProxyPaths(SandboxEntity sandbox, String path) {
        String normalized = path.startsWith("/") ? path : "/" + path;
        String namespace = sandbox.getNamespace();
        String podName = sandbox.getPodName();
        String serviceName = sandbox.getServiceName();
        int runtimePort = properties.getRuntimePort();
        return List.of(
            "/api/v1/namespaces/" + namespace + "/pods/" + podName + ":" + runtimePort + "/proxy" + normalized,
            "/api/v1/namespaces/" + namespace + "/pods/" + podName + "/proxy" + normalized,
            "/api/v1/namespaces/" + namespace + "/services/" + serviceName + ":http/proxy" + normalized,
            "/api/v1/namespaces/" + namespace + "/services/" + serviceName + "/proxy" + normalized
        );
    }

    private void deleteSandboxQuietly(String namespace, String podName, String serviceName) {
        processRunner.run(
            List.of(
                properties.getKubectlBinary(),
                "-n", namespace,
                "delete", "service", serviceName,
                "--ignore-not-found=true"
            ),
            null,
            Duration.ofSeconds(20)
        );
        processRunner.run(
            List.of(
                properties.getKubectlBinary(),
                "-n", namespace,
                "delete", "pod", podName,
                "--ignore-not-found=true"
            ),
            null,
            Duration.ofSeconds(20)
        );
    }

    private void runOrThrow(List<String> command, String stdin, Duration timeout, String code, int statusCode) {
        ProcessRunner.ProcessResult result = processRunner.run(command, stdin, timeout);
        if (result.exitCode() != 0) {
            String message = result.stderr().isBlank() ? result.stdout() : result.stderr();
            throw new AppException(code, message, statusCode);
        }
    }
}
