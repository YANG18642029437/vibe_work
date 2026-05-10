package com.vibework.controlplane.config;

import com.vibework.controlplane.config.properties.SandboxRuntimeProperties;
import com.vibework.controlplane.opensandbox.DockerOpenSandboxGateway;
import com.vibework.controlplane.opensandbox.KubernetesOpenSandboxGateway;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.opensandbox.config.DockerOpenSandboxProperties;
import com.vibework.controlplane.opensandbox.config.KubernetesOpenSandboxProperties;
import com.vibework.controlplane.sandbox.impl.FakeSandboxGateway;
import com.vibework.controlplane.sandbox.impl.DefaultWorkspaceProvisioner;
import com.vibework.controlplane.sandbox.domain.enums.SandboxMode;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import com.vibework.controlplane.sandbox.interfaces.WorkspaceProvisioner;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.service.ProjectService;
import com.vibework.controlplane.service.impl.ProjectServiceImpl;
import com.vibework.controlplane.agentdialog.AgentDialogClient;
import java.time.Clock;
import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@Configuration
@EnableConfigurationProperties(SandboxRuntimeProperties.class)
public class ControlPlaneBeans {

  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }

  @Bean
  SandboxGateway sandboxGateway(
      SandboxRuntimeProperties runtimeProperties,
      Clock clock
  ) {
    SandboxMode mode = runtimeProperties.resolvedMode();
    if (mode == SandboxMode.FAKE_SANDBOX) {
      return new FakeSandboxGateway(
          runtimeProperties.resolvedFakeAgentDialogBaseUrl(),
          clock,
          runtimeProperties.resolvedFakePreviewPort()
      );
    }
    SandboxRuntimeProperties.OpenSandboxConfig resolved = runtimeProperties.resolvedOpenSandboxConfig(mode);
    OpenSandboxProperties properties = new OpenSandboxProperties(
        resolved.getBaseUrl(),
        resolved.getApiKey(),
        Boolean.TRUE.equals(resolved.getUseServerProxy()),
        resolved.getSandboxImage(),
        resolved.getStartupCommand(),
        resolved.getCodexSandboxMode(),
        resolved.getAgentDialogPort() == null ? 8787 : resolved.getAgentDialogPort(),
        resolved.getSandboxTimeoutSeconds() == null ? 3600 : resolved.getSandboxTimeoutSeconds(),
        Map.of(
            "cpu", resolved.getResourceCpu() == null ? "1000m" : resolved.getResourceCpu(),
            "memory", resolved.getResourceMemory() == null ? "1Gi" : resolved.getResourceMemory()
        ),
        resolved.getOpenaiApiKey(),
        resolved.getOpenaiBaseUrl(),
        resolved.getWorkspacePersistenceEnabled() == null || resolved.getWorkspacePersistenceEnabled(),
        defaultString(resolved.getWorkspaceVolumeName(), "project-workspace"),
        defaultString(resolved.getWorkspaceVolumeClaimPrefix(), "vibe-work"),
        resolved.getWorkspaceVolumeCreateIfNotExists() == null || resolved.getWorkspaceVolumeCreateIfNotExists(),
        Boolean.TRUE.equals(resolved.getWorkspaceVolumeDeleteOnSandboxTermination()),
        blankToNull(resolved.getWorkspaceVolumeStorageClass()),
        defaultString(resolved.getWorkspaceVolumeStorage(), "5Gi"),
        defaultString(resolved.getWorkspaceVolumeAccessModes(), "ReadWriteOnce")
    );
    if (mode == SandboxMode.KUBERNETES_OPEN_SANDBOX) {
      return new KubernetesOpenSandboxGateway(
          new KubernetesOpenSandboxProperties(properties).toOpenSandboxProperties(),
          clock
      );
    }
    return new DockerOpenSandboxGateway(
        new DockerOpenSandboxProperties(properties).toOpenSandboxProperties(),
        clock
    );
  }

  @Bean
  WorkspaceProvisioner workspaceProvisioner(SandboxRuntimeProperties runtimeProperties) {
    if (runtimeProperties.resolvedMode() != SandboxMode.FAKE_SANDBOX) {
      return WorkspaceProvisioner.NOOP;
    }
    return new DefaultWorkspaceProvisioner(
        runtimeProperties.resolvedFakeSeedWorkspace(),
        runtimeProperties.resolvedFakeSeedFileName()
    );
  }

  @Bean
  ProjectService projectService(
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      Clock clock,
      SandboxRuntimeProperties runtimeProperties,
      WorkspaceProvisioner workspaceProvisioner,
      @org.springframework.beans.factory.annotation.Value("${vibe-work.agent-dialog.skip-session-create:false}") boolean skipAgentDialogSession,
      @org.springframework.beans.factory.annotation.Value("${vibe-work.session.local-workspace-root:/tmp/vibe-work-web-projects}") String localWorkspaceRoot,
      @org.springframework.beans.factory.annotation.Value("${vibe-work.session.sandbox-workspace-root:/workspace/projects}") String sandboxWorkspaceRoot,
      @org.springframework.beans.factory.annotation.Value("${vibe-work.session.local-state-root:/tmp/vibe-work-web-projects/.agent-state}") String localStateRoot,
      @org.springframework.beans.factory.annotation.Value("${vibe-work.session.sandbox-state-root:/workspace/.agent-state}") String sandboxStateRoot
  ) {
    SandboxMode mode = runtimeProperties.resolvedMode();
    boolean fakeSandbox = mode == SandboxMode.FAKE_SANDBOX;
    int defaultPreviewPort = fakeSandbox
        ? runtimeProperties.resolvedFakePreviewPort()
        : 0;
    String workspaceRoot = fakeSandbox ? localWorkspaceRoot : sandboxWorkspaceRoot;
    String stateRoot = fakeSandbox ? localStateRoot : sandboxStateRoot;
    return new ProjectServiceImpl(
        projectMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        workspaceRoot,
        stateRoot,
        defaultPreviewPort,
        workspaceProvisioner,
        fakeSandbox
    );
  }

  private static String defaultString(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }
}
