package com.vibework.controlplane.config.properties;

import com.vibework.controlplane.sandbox.domain.enums.SandboxMode;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Sandbox 运行时配置，仅保留 `vibe-work.sandbox.*` 主配置体系。
 */
@Getter
@Setter
@ConfigurationProperties(prefix = "vibe-work")
public class SandboxRuntimeProperties {
  /** 旧版 fake 开关；新配置存在时以 sandbox.mode 为准。 */
  private Boolean fakeSandbox;
  /** 当前 sandbox 配置入口。 */
  private Sandbox sandbox = new Sandbox();

  public SandboxMode resolvedMode() {
    String configuredMode = sandbox == null ? null : sandbox.getMode();
    if (configuredMode != null && !configuredMode.isBlank()) {
      return SandboxMode.fromWireValue(configuredMode);
    }
    if (fakeSandbox != null) {
      return fakeSandbox ? SandboxMode.FAKE_SANDBOX : SandboxMode.OPEN_SANDBOX;
    }
    return SandboxMode.FAKE_SANDBOX;
  }

  public String resolvedFakeAgentDialogBaseUrl() {
    String value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getAgentDialogBaseUrl() : null;
    if (value != null && !value.isBlank()) {
      return value;
    }
    return "http://127.0.0.1:8787";
  }

  public int resolvedFakePreviewPort() {
    Integer value = sandbox != null && sandbox.getFake() != null ? sandbox.getFake().getPreviewPort() : null;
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

  public OpenSandboxConfig resolvedOpenSandboxConfig() {
    if (sandbox == null || sandbox.getOpensandbox() == null) {
      return new OpenSandboxConfig();
    }
    return sandbox.getOpensandbox();
  }

  /**
   * `vibe-work.sandbox.*` 主配置段。
   */
  @Getter
  @Setter
  public static class Sandbox {
    /** 运行模式：fakeSandbox 或 openSandbox；旧模式字符串会兼容映射。 */
    private String mode;
    /** fake runtime 专用配置。 */
    private Fake fake = new Fake();
    /** 真实 OpenSandbox runtime 配置。 */
    private OpenSandboxConfig opensandbox = new OpenSandboxConfig();
  }

  /**
   * fake sandbox 本地调试配置。
   */
  @Getter
  @Setter
  public static class Fake {
    /** 本地 agent-dialog 服务地址。 */
    private String agentDialogBaseUrl;
    /** fake preview 端口；未配置时表示暂无 preview。 */
    private Integer previewPort;
    /** 是否为 fake workspace 写入基础种子文件。 */
    private Boolean seedWorkspace;
    /** fake workspace 的默认种子文件名。 */
    private String seedFileName;
  }

  /**
   * OpenSandbox 连接、镜像、资源和 workspace 持久化配置。
   */
  @Getter
  @Setter
  public static class OpenSandboxConfig {
    /** OpenSandbox server 地址。 */
    private String baseUrl;
    /** OpenSandbox server API key，禁止写入仓库。 */
    private String apiKey;
    /** 是否通过 OpenSandbox server proxy 暴露 agent-dialog。 */
    private Boolean useServerProxy;
    /** 返回给浏览器的 endpoint base；`same-origin` 表示返回同源相对路径。 */
    private String publicEndpointBaseUrl;
    /** sandbox 容器镜像。 */
    private String sandboxImage;
    /** sandbox 启动后执行的 agent-dialog 入口命令。 */
    private String startupCommand;
    /** 传给 Codex 的 sandbox 权限模式。 */
    private String codexSandboxMode;
    /** agent-dialog 在 sandbox 内监听的端口。 */
    private Integer agentDialogPort;
    /** OpenSandbox 创建 sandbox 的超时时间。 */
    private Long sandboxTimeoutSeconds;
    /** sandbox CPU 资源请求。 */
    private String resourceCpu;
    /** sandbox 内存资源请求。 */
    private String resourceMemory;
    /** 注入 sandbox 的 OpenAI API key，禁止写入仓库。 */
    private String openaiApiKey;
    /** 注入 sandbox 的 OpenAI base URL。 */
    private String openaiBaseUrl;
    /** 注入 sandbox 的统一 LLM 网关 timeout，单位毫秒。 */
    private String gatewayTimeoutMs;
    /** 注入 sandbox 的结构化模型目录 JSON。 */
    private String gatewayModelsJson;
    /** 注入 agent-dialog 的 control-plane 内网地址，用于 Skill catalog、resolve 和下载。 */
    private String controlPlaneBaseUrl;
    /** 注入 agent-dialog 的回调地址，用于运行时配置变更同步。 */
    private String controlPlaneCallbackUrl;
    /** agent-dialog 回调 control-plane 时携带的 token，禁止写入仓库。 */
    private String controlPlaneCallbackToken;
    /** 是否启用 OpenSandbox workspace volume 持久化。 */
    private Boolean workspacePersistenceEnabled;
    /** 固定 workspace volume 名称；为空时按项目生成。 */
    private String workspaceVolumeName;
    /** 项目级 workspace volume claim 前缀。 */
    private String workspaceVolumeClaimPrefix;
    /** volume 不存在时是否由 OpenSandbox 创建。 */
    private Boolean workspaceVolumeCreateIfNotExists;
    /** sandbox 结束时是否删除 workspace volume。 */
    private Boolean workspaceVolumeDeleteOnSandboxTermination;
    /** Kubernetes PVC storageClass；Docker runtime 可忽略。 */
    private String workspaceVolumeStorageClass;
    /** workspace volume 存储容量。 */
    private String workspaceVolumeStorage;
    /** workspace volume 访问模式。 */
    private String workspaceVolumeAccessModes;

  }
}
