package com.vibework.controlplane.config.properties;

import com.vibework.controlplane.sandbox.domain.enums.SandboxMode;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "vibe-work")
public class SandboxRuntimeProperties {
  private Boolean fakeSandbox;
  private Sandbox sandbox = new Sandbox();
  private LegacyOpenSandbox opensandbox = new LegacyOpenSandbox();
  private AgentDialog agentDialog = new AgentDialog();
  private Preview preview = new Preview();

  public Boolean getFakeSandbox() {
    return fakeSandbox;
  }

  public void setFakeSandbox(Boolean fakeSandbox) {
    this.fakeSandbox = fakeSandbox;
  }

  public Sandbox getSandbox() {
    return sandbox;
  }

  public void setSandbox(Sandbox sandbox) {
    this.sandbox = sandbox;
  }

  public LegacyOpenSandbox getOpensandbox() {
    return opensandbox;
  }

  public void setOpensandbox(LegacyOpenSandbox opensandbox) {
    this.opensandbox = opensandbox;
  }

  public AgentDialog getAgentDialog() {
    return agentDialog;
  }

  public void setAgentDialog(AgentDialog agentDialog) {
    this.agentDialog = agentDialog;
  }

  public Preview getPreview() {
    return preview;
  }

  public void setPreview(Preview preview) {
    this.preview = preview;
  }

  public SandboxMode resolvedMode() {
    String configuredMode = sandbox == null ? null : sandbox.getMode();
    if (configuredMode != null && !configuredMode.isBlank()) {
      return SandboxMode.fromWireValue(configuredMode);
    }
    if (fakeSandbox != null) {
      return fakeSandbox ? SandboxMode.FAKE_SANDBOX : SandboxMode.DOCKER_OPEN_SANDBOX;
    }
    return SandboxMode.FAKE_SANDBOX;
  }

  public String resolvedFakeAgentDialogBaseUrl() {
    String value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getAgentDialogBaseUrl() : null;
    if (value != null && !value.isBlank()) {
      return value;
    }
    value = agentDialog == null ? null : agentDialog.getBaseUrl();
    if (value != null && !value.isBlank()) {
      return value;
    }
    return "http://127.0.0.1:8787";
  }

  public int resolvedFakePreviewPort() {
    Integer value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getPreviewPort() : null;
    if (value != null) {
      return value;
    }
    value = preview == null ? null : preview.getPort();
    return value == null ? 0 : value;
  }

  public boolean resolvedFakeSeedWorkspace() {
    Boolean value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getSeedWorkspace() : null;
    return value == null || value;
  }

  public String resolvedFakeSeedFileName() {
    String value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getSeedFileName() : null;
    if (value == null || value.isBlank()) {
      return "README.md";
    }
    return value;
  }

  public OpenSandboxConfig resolvedOpenSandboxConfig(SandboxMode mode) {
    OpenSandboxConfig modeConfig;
    if (mode == SandboxMode.KUBERNETES_OPEN_SANDBOX) {
      modeConfig = sandbox == null ? null : sandbox.getKubernetesOpensandbox();
    } else {
      modeConfig = sandbox == null ? null : sandbox.getDockerOpensandbox();
    }
    OpenSandboxConfig merged = new OpenSandboxConfig();
    merged.mergeFrom(opensandbox);
    merged.mergeFrom(modeConfig);
    return merged;
  }

  public static class Sandbox {
    private String mode;
    private Fake fake = new Fake();
    private OpenSandboxConfig dockerOpensandbox = new OpenSandboxConfig();
    private OpenSandboxConfig kubernetesOpensandbox = new OpenSandboxConfig();

    public String getMode() {
      return mode;
    }

    public void setMode(String mode) {
      this.mode = mode;
    }

    public Fake getFake() {
      return fake;
    }

    public void setFake(Fake fake) {
      this.fake = fake;
    }

    public OpenSandboxConfig getDockerOpensandbox() {
      return dockerOpensandbox;
    }

    public void setDockerOpensandbox(OpenSandboxConfig dockerOpensandbox) {
      this.dockerOpensandbox = dockerOpensandbox;
    }

    public OpenSandboxConfig getKubernetesOpensandbox() {
      return kubernetesOpensandbox;
    }

    public void setKubernetesOpensandbox(OpenSandboxConfig kubernetesOpensandbox) {
      this.kubernetesOpensandbox = kubernetesOpensandbox;
    }
  }

  public static class Fake {
    private String agentDialogBaseUrl;
    private Integer previewPort;
    private Boolean seedWorkspace;
    private String seedFileName;

    public String getAgentDialogBaseUrl() {
      return agentDialogBaseUrl;
    }

    public void setAgentDialogBaseUrl(String agentDialogBaseUrl) {
      this.agentDialogBaseUrl = agentDialogBaseUrl;
    }

    public Integer getPreviewPort() {
      return previewPort;
    }

    public void setPreviewPort(Integer previewPort) {
      this.previewPort = previewPort;
    }

    public Boolean getSeedWorkspace() {
      return seedWorkspace;
    }

    public void setSeedWorkspace(Boolean seedWorkspace) {
      this.seedWorkspace = seedWorkspace;
    }

    public String getSeedFileName() {
      return seedFileName;
    }

    public void setSeedFileName(String seedFileName) {
      this.seedFileName = seedFileName;
    }
  }

  public static class OpenSandboxConfig {
    private String baseUrl;
    private String apiKey;
    private Boolean useServerProxy;
    private String sandboxImage;
    private String startupCommand;
    private String codexSandboxMode;
    private Integer agentDialogPort;
    private Long sandboxTimeoutSeconds;
    private String resourceCpu;
    private String resourceMemory;
    private String openaiApiKey;
    private String openaiBaseUrl;
    private Boolean workspacePersistenceEnabled;
    private String workspaceVolumeName;
    private String workspaceVolumeClaimPrefix;
    private Boolean workspaceVolumeCreateIfNotExists;
    private Boolean workspaceVolumeDeleteOnSandboxTermination;
    private String workspaceVolumeStorageClass;
    private String workspaceVolumeStorage;
    private String workspaceVolumeAccessModes;

    public String getBaseUrl() {
      return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
      this.baseUrl = baseUrl;
    }

    public String getApiKey() {
      return apiKey;
    }

    public void setApiKey(String apiKey) {
      this.apiKey = apiKey;
    }

    public Boolean getUseServerProxy() {
      return useServerProxy;
    }

    public void setUseServerProxy(Boolean useServerProxy) {
      this.useServerProxy = useServerProxy;
    }

    public String getSandboxImage() {
      return sandboxImage;
    }

    public void setSandboxImage(String sandboxImage) {
      this.sandboxImage = sandboxImage;
    }

    public String getStartupCommand() {
      return startupCommand;
    }

    public void setStartupCommand(String startupCommand) {
      this.startupCommand = startupCommand;
    }

    public String getCodexSandboxMode() {
      return codexSandboxMode;
    }

    public void setCodexSandboxMode(String codexSandboxMode) {
      this.codexSandboxMode = codexSandboxMode;
    }

    public Integer getAgentDialogPort() {
      return agentDialogPort;
    }

    public void setAgentDialogPort(Integer agentDialogPort) {
      this.agentDialogPort = agentDialogPort;
    }

    public Long getSandboxTimeoutSeconds() {
      return sandboxTimeoutSeconds;
    }

    public void setSandboxTimeoutSeconds(Long sandboxTimeoutSeconds) {
      this.sandboxTimeoutSeconds = sandboxTimeoutSeconds;
    }

    public String getResourceCpu() {
      return resourceCpu;
    }

    public void setResourceCpu(String resourceCpu) {
      this.resourceCpu = resourceCpu;
    }

    public String getResourceMemory() {
      return resourceMemory;
    }

    public void setResourceMemory(String resourceMemory) {
      this.resourceMemory = resourceMemory;
    }

    public String getOpenaiApiKey() {
      return openaiApiKey;
    }

    public void setOpenaiApiKey(String openaiApiKey) {
      this.openaiApiKey = openaiApiKey;
    }

    public String getOpenaiBaseUrl() {
      return openaiBaseUrl;
    }

    public void setOpenaiBaseUrl(String openaiBaseUrl) {
      this.openaiBaseUrl = openaiBaseUrl;
    }

    public Boolean getWorkspacePersistenceEnabled() {
      return workspacePersistenceEnabled;
    }

    public void setWorkspacePersistenceEnabled(Boolean workspacePersistenceEnabled) {
      this.workspacePersistenceEnabled = workspacePersistenceEnabled;
    }

    public String getWorkspaceVolumeName() {
      return workspaceVolumeName;
    }

    public void setWorkspaceVolumeName(String workspaceVolumeName) {
      this.workspaceVolumeName = workspaceVolumeName;
    }

    public String getWorkspaceVolumeClaimPrefix() {
      return workspaceVolumeClaimPrefix;
    }

    public void setWorkspaceVolumeClaimPrefix(String workspaceVolumeClaimPrefix) {
      this.workspaceVolumeClaimPrefix = workspaceVolumeClaimPrefix;
    }

    public Boolean getWorkspaceVolumeCreateIfNotExists() {
      return workspaceVolumeCreateIfNotExists;
    }

    public void setWorkspaceVolumeCreateIfNotExists(Boolean workspaceVolumeCreateIfNotExists) {
      this.workspaceVolumeCreateIfNotExists = workspaceVolumeCreateIfNotExists;
    }

    public Boolean getWorkspaceVolumeDeleteOnSandboxTermination() {
      return workspaceVolumeDeleteOnSandboxTermination;
    }

    public void setWorkspaceVolumeDeleteOnSandboxTermination(Boolean workspaceVolumeDeleteOnSandboxTermination) {
      this.workspaceVolumeDeleteOnSandboxTermination = workspaceVolumeDeleteOnSandboxTermination;
    }

    public String getWorkspaceVolumeStorageClass() {
      return workspaceVolumeStorageClass;
    }

    public void setWorkspaceVolumeStorageClass(String workspaceVolumeStorageClass) {
      this.workspaceVolumeStorageClass = workspaceVolumeStorageClass;
    }

    public String getWorkspaceVolumeStorage() {
      return workspaceVolumeStorage;
    }

    public void setWorkspaceVolumeStorage(String workspaceVolumeStorage) {
      this.workspaceVolumeStorage = workspaceVolumeStorage;
    }

    public String getWorkspaceVolumeAccessModes() {
      return workspaceVolumeAccessModes;
    }

    public void setWorkspaceVolumeAccessModes(String workspaceVolumeAccessModes) {
      this.workspaceVolumeAccessModes = workspaceVolumeAccessModes;
    }

    void mergeFrom(OpenSandboxConfig source) {
      if (source == null) {
        return;
      }
      if (isBlank(baseUrl) && !isBlank(source.baseUrl)) {
        baseUrl = source.baseUrl;
      }
      if (isBlank(apiKey) && !isBlank(source.apiKey)) {
        apiKey = source.apiKey;
      }
      if (useServerProxy == null && source.useServerProxy != null) {
        useServerProxy = source.useServerProxy;
      }
      if (isBlank(sandboxImage) && !isBlank(source.sandboxImage)) {
        sandboxImage = source.sandboxImage;
      }
      if (isBlank(startupCommand) && !isBlank(source.startupCommand)) {
        startupCommand = source.startupCommand;
      }
      if (isBlank(codexSandboxMode) && !isBlank(source.codexSandboxMode)) {
        codexSandboxMode = source.codexSandboxMode;
      }
      if (agentDialogPort == null && source.agentDialogPort != null) {
        agentDialogPort = source.agentDialogPort;
      }
      if (sandboxTimeoutSeconds == null && source.sandboxTimeoutSeconds != null) {
        sandboxTimeoutSeconds = source.sandboxTimeoutSeconds;
      }
      if (isBlank(resourceCpu) && !isBlank(source.resourceCpu)) {
        resourceCpu = source.resourceCpu;
      }
      if (isBlank(resourceMemory) && !isBlank(source.resourceMemory)) {
        resourceMemory = source.resourceMemory;
      }
      if (isBlank(openaiApiKey) && !isBlank(source.openaiApiKey)) {
        openaiApiKey = source.openaiApiKey;
      }
      if (isBlank(openaiBaseUrl) && !isBlank(source.openaiBaseUrl)) {
        openaiBaseUrl = source.openaiBaseUrl;
      }
      if (workspacePersistenceEnabled == null && source.workspacePersistenceEnabled != null) {
        workspacePersistenceEnabled = source.workspacePersistenceEnabled;
      }
      if (isBlank(workspaceVolumeName) && !isBlank(source.workspaceVolumeName)) {
        workspaceVolumeName = source.workspaceVolumeName;
      }
      if (isBlank(workspaceVolumeClaimPrefix) && !isBlank(source.workspaceVolumeClaimPrefix)) {
        workspaceVolumeClaimPrefix = source.workspaceVolumeClaimPrefix;
      }
      if (workspaceVolumeCreateIfNotExists == null && source.workspaceVolumeCreateIfNotExists != null) {
        workspaceVolumeCreateIfNotExists = source.workspaceVolumeCreateIfNotExists;
      }
      if (workspaceVolumeDeleteOnSandboxTermination == null && source.workspaceVolumeDeleteOnSandboxTermination != null) {
        workspaceVolumeDeleteOnSandboxTermination = source.workspaceVolumeDeleteOnSandboxTermination;
      }
      if (isBlank(workspaceVolumeStorageClass) && !isBlank(source.workspaceVolumeStorageClass)) {
        workspaceVolumeStorageClass = source.workspaceVolumeStorageClass;
      }
      if (isBlank(workspaceVolumeStorage) && !isBlank(source.workspaceVolumeStorage)) {
        workspaceVolumeStorage = source.workspaceVolumeStorage;
      }
      if (isBlank(workspaceVolumeAccessModes) && !isBlank(source.workspaceVolumeAccessModes)) {
        workspaceVolumeAccessModes = source.workspaceVolumeAccessModes;
      }
    }

    private boolean isBlank(String value) {
      return value == null || value.isBlank();
    }
  }

  public static class LegacyOpenSandbox extends OpenSandboxConfig {
  }

  public static class AgentDialog {
    private String baseUrl;

    public String getBaseUrl() {
      return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
      this.baseUrl = baseUrl;
    }
  }

  public static class Preview {
    private Integer port;

    public Integer getPort() {
      return port;
    }

    public void setPort(Integer port) {
      this.port = port;
    }
  }
}
