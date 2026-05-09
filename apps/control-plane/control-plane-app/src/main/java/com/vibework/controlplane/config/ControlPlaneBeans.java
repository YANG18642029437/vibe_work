package com.vibework.controlplane.config;

import com.vibework.controlplane.opensandbox.OpenSandboxGateway;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.FakeSandboxGateway;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.session.service.AgentSessionService;
import com.vibework.controlplane.session.service.impl.AgentSessionServiceImpl;
import com.vibework.controlplane.session.interfaces.AgentDialogClient;
import java.time.Clock;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ControlPlaneBeans {

  @Bean
  Clock clock() {
    return Clock.systemUTC();
  }

  @Bean
  SandboxGateway sandboxGateway(
      @Value("${vibe-work.fake-sandbox:true}") boolean fakeSandbox,
      @Value("${vibe-work.agent-dialog.base-url:http://127.0.0.1:8787}") String agentDialogBaseUrl,
      @Value("${vibe-work.opensandbox.base-url:http://127.0.0.1:8081}") String opensandboxBaseUrl,
      @Value("${vibe-work.opensandbox.api-key:}") String opensandboxApiKey,
      @Value("${vibe-work.opensandbox.use-server-proxy:true}") boolean opensandboxUseServerProxy,
      @Value("${vibe-work.opensandbox.sandbox-image:vibe-work/agent-dialog:local}") String opensandboxImage,
      @Value("${vibe-work.opensandbox.startup-command:}") String opensandboxStartupCommand,
      @Value("${vibe-work.opensandbox.codex-sandbox-mode:danger-full-access}") String codexSandboxMode,
      @Value("${vibe-work.opensandbox.agent-dialog-port:8787}") int agentDialogPort,
      @Value("${vibe-work.opensandbox.sandbox-timeout-seconds:3600}") long sandboxTimeoutSeconds,
      @Value("${vibe-work.opensandbox.resource-cpu:1000m}") String resourceCpu,
      @Value("${vibe-work.opensandbox.resource-memory:1Gi}") String resourceMemory,
      @Value("${vibe-work.opensandbox.openai-api-key:}") String openaiApiKey,
      @Value("${vibe-work.opensandbox.openai-base-url:}") String openaiBaseUrl,
      @Value("${vibe-work.preview.port:0}") int previewPort,
      Clock clock
  ) {
    if (fakeSandbox) {
      return new FakeSandboxGateway(agentDialogBaseUrl, clock, previewPort);
    }
    OpenSandboxProperties properties = new OpenSandboxProperties(
        opensandboxBaseUrl,
        opensandboxApiKey,
        opensandboxUseServerProxy,
        opensandboxImage,
        opensandboxStartupCommand,
        codexSandboxMode,
        agentDialogPort,
        sandboxTimeoutSeconds,
        Map.of("cpu", resourceCpu, "memory", resourceMemory),
        openaiApiKey,
        openaiBaseUrl
    );
    return new OpenSandboxGateway(properties, clock);
  }

  @Bean
  AgentSessionService agentSessionService(
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      Clock clock,
      @Value("${vibe-work.fake-sandbox:true}") boolean fakeSandbox,
      @Value("${vibe-work.agent-dialog.skip-session-create:false}") boolean skipAgentDialogSession,
      @Value("${vibe-work.session.local-workspace-root:/tmp/vibe-work-web-projects}") String localWorkspaceRoot,
      @Value("${vibe-work.session.sandbox-workspace-root:/workspace/projects}") String sandboxWorkspaceRoot,
      @Value("${vibe-work.session.local-state-root:/tmp/vibe-work-web-projects/.agent-state}") String localStateRoot,
      @Value("${vibe-work.session.sandbox-state-root:/workspace/.agent-state}") String sandboxStateRoot,
      @Value("${vibe-work.preview.port:0}") int defaultPreviewPort
  ) {
    String workspaceRoot = fakeSandbox ? localWorkspaceRoot : sandboxWorkspaceRoot;
    String stateRoot = fakeSandbox ? localStateRoot : sandboxStateRoot;
    return new AgentSessionServiceImpl(
        projectMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        workspaceRoot,
        stateRoot,
        defaultPreviewPort
    );
  }
}
