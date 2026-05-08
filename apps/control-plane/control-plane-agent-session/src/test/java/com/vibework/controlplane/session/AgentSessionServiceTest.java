package com.vibework.controlplane.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.vibework.controlplane.common.Provider;
import com.vibework.controlplane.sandbox.FakeSandboxGateway;
import com.vibework.controlplane.session.application.AgentSessionService;
import com.vibework.controlplane.session.application.command.CreateProjectCommand;
import com.vibework.controlplane.session.application.command.CreateProjectSessionCommand;
import com.vibework.controlplane.session.application.dto.ProjectCardView;
import com.vibework.controlplane.session.application.dto.ProjectSessionView;
import com.vibework.controlplane.session.client.AgentDialogSessionResult;
import com.vibework.controlplane.session.repository.InMemoryAgentSessionRepository;
import com.vibework.controlplane.session.repository.InMemoryProjectRepository;
import com.vibework.controlplane.session.repository.InMemorySandboxBindingRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class AgentSessionServiceTest {

  @Test
  void createsOnlyProjectMetadataBeforeSessionStarts() {
    AgentSessionService service = newService();

    ProjectCardView project = service.createProject(new CreateProjectCommand("Todo App", "demo", Provider.CODEX));

    assertThat(project.provider()).isEqualTo(Provider.CODEX);
    assertThat(project.runnerMode()).isEqualTo("codex_app_server");
    assertThat(project.sandboxStatus()).isEqualTo("not_started");
    assertThat(service.listProjects().items()).hasSize(1);
    assertThat(service.listProjects().items().get(0).projectId()).isEqualTo(project.projectId());
  }

  @Test
  void createsFakeSandboxAndAgentDialogSessionWhenProjectSessionStarts() {
    AgentSessionService service = newService();
    ProjectCardView project = service.createProject(new CreateProjectCommand("Todo App", "demo", Provider.CODEX));

    ProjectSessionView session = service.createOrGetProjectSession(
        project.projectId(),
        new CreateProjectSessionCommand("browser_one", null)
    );

    assertThat(session.project().projectId()).isEqualTo(project.projectId());
    assertThat(session.session().agentSessionId()).startsWith("as_");
    assertThat(session.session().agentDialogSessionId()).isEqualTo("adlg_as_demo");
    assertThat(session.session().sessionStatus()).isEqualTo("ready");
    assertThat(session.sandbox().opensandboxId()).isEqualTo("fake-sandbox-" + project.projectId());
    assertThat(session.sandbox().sandboxStatus()).isEqualTo("ready");
    assertThat(session.sandbox().agentDialogPublicBaseUrl()).isEqualTo("http://127.0.0.1:8787");
    assertThat(session.runtimeDefaults().model()).isEqualTo("default");
    assertThat(session.runtimeDefaults().permissionMode()).isEqualTo("acceptEdits");
    assertThat(session.runtimeDefaults().thinkingEnabled()).isTrue();
    assertThat(session.capabilities().supportsInterrupt()).isTrue();
    assertThat(session.capabilities().supportsApproval()).isTrue();
    assertThat(session.capabilities().supportsReasoning()).isTrue();
    assertThat(session.capabilities().supportsAttachments()).isTrue();
    assertThat(session.capabilities().supportsSlashTools()).isTrue();
    assertThat(session.runtimeAccess().authMode()).isEqualTo("none");
    assertThat(session.browserLease().browserClientId()).isEqualTo("browser_one");
    assertThat(session.browserLease().replacedPrevious()).isFalse();
  }

  @Test
  void reusesProjectSessionAndMarksBrowserTakeover() {
    AgentSessionService service = newService();
    ProjectCardView project = service.createProject(new CreateProjectCommand("Todo App", "demo", Provider.CLAUDE));
    ProjectSessionView first = service.createOrGetProjectSession(
        project.projectId(),
        new CreateProjectSessionCommand("browser_one", null)
    );

    ProjectSessionView second = service.createOrGetProjectSession(
        project.projectId(),
        new CreateProjectSessionCommand("browser_two", null)
    );

    assertThat(second.session().agentSessionId()).isEqualTo(first.session().agentSessionId());
    assertThat(second.session().agentDialogSessionId()).isEqualTo(first.session().agentDialogSessionId());
    assertThat(second.browserLease().browserClientId()).isEqualTo("browser_two");
    assertThat(second.browserLease().replacedPrevious()).isTrue();
  }

  private static AgentSessionService newService() {
    Clock clock = Clock.fixed(Instant.parse("2026-05-07T08:00:00Z"), ZoneOffset.UTC);
    return new AgentSessionService(
        new InMemoryProjectRepository(),
        new InMemoryAgentSessionRepository(),
        new InMemorySandboxBindingRepository(),
        new FakeSandboxGateway("http://127.0.0.1:8787", clock),
        input -> new AgentDialogSessionResult("adlg_as_demo", null),
        clock,
        false,
        "/tmp/vibe-work-web-projects",
        "/tmp/vibe-work-web-projects/.agent-state"
    );
  }
}
