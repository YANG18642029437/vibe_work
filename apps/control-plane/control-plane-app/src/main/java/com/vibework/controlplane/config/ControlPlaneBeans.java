package com.vibework.controlplane.config;

import com.vibework.controlplane.opensandbox.OpenSandboxGateway;
import com.vibework.controlplane.opensandbox.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.FakeSandboxGateway;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.session.application.AgentSessionService;
import com.vibework.controlplane.session.client.AgentDialogClient;
import com.vibework.controlplane.session.repository.InMemoryAgentSessionRepository;
import com.vibework.controlplane.session.repository.InMemoryProjectRepository;
import com.vibework.controlplane.session.repository.InMemorySandboxBindingRepository;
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
      @Value("${vibe-work.opensandbox.agent-dialog-port:8787}") int agentDialogPort,
      @Value("${vibe-work.opensandbox.sandbox-timeout-seconds:3600}") long sandboxTimeoutSeconds,
      @Value("${vibe-work.opensandbox.resource-cpu:1000m}") String resourceCpu,
      @Value("${vibe-work.opensandbox.resource-memory:1Gi}") String resourceMemory,
      Clock clock
  ) {
    if (fakeSandbox) {
      return new FakeSandboxGateway(agentDialogBaseUrl, clock);
    }
    OpenSandboxProperties properties = new OpenSandboxProperties(
        opensandboxBaseUrl,
        opensandboxApiKey,
        opensandboxUseServerProxy,
        opensandboxImage,
        opensandboxStartupCommand,
        agentDialogPort,
        sandboxTimeoutSeconds,
        Map.of("cpu", resourceCpu, "memory", resourceMemory)
    );
    return new OpenSandboxGateway(properties, clock);
  }

  @Bean
  AgentSessionService agentSessionService(
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      @Value("${vibe-work.fake-sandbox:true}") boolean fakeSandbox,
      @Value("${vibe-work.agent-dialog.skip-session-create:false}") boolean skipAgentDialogSession,
      @Value("${vibe-work.session.local-workspace-root:/tmp/vibe-work-web-projects}") String localWorkspaceRoot,
      @Value("${vibe-work.session.sandbox-workspace-root:/workspace/projects}") String sandboxWorkspaceRoot,
      @Value("${vibe-work.session.local-state-root:/tmp/vibe-work-web-projects/.agent-state}") String localStateRoot,
      @Value("${vibe-work.session.sandbox-state-root:/workspace/.agent-state}") String sandboxStateRoot
  ) {
    String workspaceRoot = fakeSandbox ? localWorkspaceRoot : sandboxWorkspaceRoot;
    String stateRoot = fakeSandbox ? localStateRoot : sandboxStateRoot;
    return new AgentSessionService(
        new InMemoryProjectRepository(),
        new InMemoryAgentSessionRepository(),
        new InMemorySandboxBindingRepository(),
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        workspaceRoot,
        stateRoot
    );
  }
}
