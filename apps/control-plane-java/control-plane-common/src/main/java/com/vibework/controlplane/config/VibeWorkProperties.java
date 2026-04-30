package com.vibework.controlplane.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Data
@ConfigurationProperties(prefix = "vibework")
public class VibeWorkProperties {

    private String namespace = "vibe-work";
    private int runtimePort = 8080;
    private String defaultRuntimeImage = "vibe-work-runtime-agent:local";
    private int sandboxReadyTimeoutMs = 120_000;
    private int sandboxPollIntervalMs = 2_000;
    private int defaultExecTimeoutMs = 15_000;
    private int maxLogsLimit = 200;
    private int defaultTtlSeconds = 3_600;
    private int sandboxGcIntervalMs = 60_000;
    private String kubectlBinary = "kubectl";
    private String workspacePvcSize = "5Gi";
    private String workspacePvcStorageClass = "";
    private boolean aiEnabled = false;
    private String aiBaseUrl = "http://127.0.0.1:8317/v1";
    private String aiApiKey;
    private String aiModel = "codex";
    private int aiTimeoutMs = 15_000;
    private boolean piAgentEnabled = false;
    private String piAgentBaseUrl = "http://127.0.0.1:8357";
    private int piAgentTimeoutMs = 15_000;
    private int agentSessionTimeoutMs = 15_000;
    private String agentBridgeBaseUrl = "http://127.0.0.1:18787";
    private int agentBridgePort = 8787;
    private String agentBridgeToken;
    private String agentBridgeWorkspacePath = "/workspace";
    private String agentBridgeDefaultProvider = "codex";
    private String agentBridgeDefaultRunnerMode = "codex_exec_resume";
    private boolean openSandboxEnabled = false;
    private String openSandboxBaseUrl = "http://127.0.0.1:8080";
    private String openSandboxApiKey;
    private String openSandboxImage = "vibe-work/agent-bridge:local";
    private String openSandboxCpu = "500m";
    private String openSandboxMemory = "1Gi";
    private int openSandboxTimeoutSeconds = 3_600;
    private boolean openSandboxUseServerProxy = true;
}
