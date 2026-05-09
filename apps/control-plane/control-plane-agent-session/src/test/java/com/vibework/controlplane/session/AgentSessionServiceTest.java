package com.vibework.controlplane.session;

import static org.assertj.core.api.Assertions.assertThat;

import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.sandbox.FakeSandboxGateway;
import com.vibework.controlplane.session.service.AgentSessionService;
import com.vibework.controlplane.session.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.session.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.session.domain.vo.ProjectCardView;
import com.vibework.controlplane.session.domain.vo.ProjectSessionView;
import com.vibework.controlplane.session.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.session.domain.dto.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.session.service.impl.AgentSessionServiceImpl;
import com.vibework.controlplane.session.service.impl.InMemoryAgentSessionRepository;
import com.vibework.controlplane.session.service.impl.InMemoryProjectRepository;
import com.vibework.controlplane.session.service.impl.InMemorySandboxBindingRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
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
    assertThat(session.sandbox().workspacePath()).contains("/ws_");
    assertThat(session.sandbox().workspacePath()).doesNotContain("/project_");
    assertThat(session.runtimeDefaults().model()).isEqualTo("gpt-5.5");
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

  @Test
  void returnsPreviewDescriptorAfterSessionReady() {
    AgentSessionService service = newService();
    ProjectCardView project = service.createProject(new CreateProjectCommand("Todo App", "demo", Provider.CODEX));
    service.createOrGetProjectSession(project.projectId(), new CreateProjectSessionCommand("browser_one", null));

    var preview = service.getProjectPreview(project.projectId(), null);
    var requestedPreview = service.getProjectPreview(project.projectId(), 4321);

    assertThat(preview.projectId()).isEqualTo(project.projectId());
    assertThat(preview.status()).isEqualTo("ready");
    assertThat(preview.port()).isEqualTo(4173);
    assertThat(preview.url()).isEqualTo("http://127.0.0.1:4173");
    assertThat(preview.source()).isEqualTo("configured");

    assertThat(requestedPreview.status()).isEqualTo("ready");
    assertThat(requestedPreview.port()).isEqualTo(4321);
    assertThat(requestedPreview.url()).isEqualTo("http://127.0.0.1:4321");
    assertThat(requestedPreview.source()).isEqualTo("requested");
  }

  @Test
  void returnsNotConfiguredPreviewBeforeSessionStarts() {
    AgentSessionService service = newService();
    ProjectCardView project = service.createProject(new CreateProjectCommand("Todo App", "demo", Provider.CODEX));

    var preview = service.getProjectPreview(project.projectId(), null);

    assertThat(preview.projectId()).isEqualTo(project.projectId());
    assertThat(preview.status()).isEqualTo("not_configured");
    assertThat(preview.port()).isEqualTo(4173);
    assertThat(preview.url()).isNull();
    assertThat(preview.message()).isEqualTo("SANDBOX_NOT_STARTED");
  }

  @Test
  void usesProjectScopedStateRootForEachProjectSession() {
    Clock clock = Clock.fixed(Instant.parse("2026-05-07T08:00:00Z"), ZoneOffset.UTC);
    List<CreateAgentDialogSessionRequest> requests = new ArrayList<>();
    AgentSessionService service = new AgentSessionServiceImpl(
        new InMemoryProjectRepository(),
        new InMemoryAgentSessionRepository(),
        new InMemorySandboxBindingRepository(),
        new FakeSandboxGateway("http://127.0.0.1:8787", clock, 4173),
        input -> {
          requests.add(input);
          return new AgentDialogSessionResult("adlg_" + input.projectId(), null);
        },
        clock,
        false,
        "/tmp/vibe-work-web-projects",
        "/tmp/vibe-work-web-projects/.agent-state",
        4173
    );

    ProjectCardView first = service.createProject(new CreateProjectCommand("P1", "demo", Provider.CODEX));
    ProjectCardView second = service.createProject(new CreateProjectCommand("P2", "demo", Provider.CODEX));
    service.createOrGetProjectSession(first.projectId(), new CreateProjectSessionCommand("browser_1", null));
    service.createOrGetProjectSession(second.projectId(), new CreateProjectSessionCommand("browser_2", null));

    assertThat(requests).hasSize(2);
    assertThat(requests.get(0).stateRoot()).startsWith("/tmp/vibe-work-web-projects/ws_");
    assertThat(requests.get(1).stateRoot()).startsWith("/tmp/vibe-work-web-projects/ws_");
    assertThat(requests.get(0).stateRoot()).endsWith("/.agent-state");
    assertThat(requests.get(1).stateRoot()).endsWith("/.agent-state");
    assertThat(requests.get(0).stateRoot()).doesNotContain("/project_");
    assertThat(requests.get(1).stateRoot()).doesNotContain("/project_");
    assertThat(requests.get(0).stateRoot()).isNotEqualTo(requests.get(1).stateRoot());
  }

  private static AgentSessionService newService() {
    Clock clock = Clock.fixed(Instant.parse("2026-05-07T08:00:00Z"), ZoneOffset.UTC);
    return new AgentSessionServiceImpl(
        new InMemoryProjectRepository(),
        new InMemoryAgentSessionRepository(),
        new InMemorySandboxBindingRepository(),
        new FakeSandboxGateway("http://127.0.0.1:8787", clock, 4173),
        input -> new AgentDialogSessionResult("adlg_as_demo", null),
        clock,
        false,
        "/tmp/vibe-work-web-projects",
        "/tmp/vibe-work-web-projects/.agent-state",
        4173
    );
  }
}
