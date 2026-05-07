package com.vibework.controlplane.config;

import com.vibework.controlplane.sandbox.FakeSandboxGateway;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.session.AgentDialogClient;
import com.vibework.controlplane.session.AgentSessionService;
import com.vibework.controlplane.session.InMemoryAgentSessionRepository;
import com.vibework.controlplane.session.InMemoryProjectRepository;
import com.vibework.controlplane.session.InMemorySandboxBindingRepository;
import java.time.Clock;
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
      @Value("${vibe-work.agent-dialog.base-url:http://127.0.0.1:8787}") String agentDialogBaseUrl,
      Clock clock
  ) {
    return new FakeSandboxGateway(agentDialogBaseUrl, clock);
  }

  @Bean
  AgentSessionService agentSessionService(
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock
  ) {
    return new AgentSessionService(
        new InMemoryProjectRepository(),
        new InMemoryAgentSessionRepository(),
        new InMemorySandboxBindingRepository(),
        sandboxGateway,
        agentDialogClient,
        clock
    );
  }
}
