package com.vibework.controlplane.session.application;

import com.vibework.controlplane.common.Ids;
import com.vibework.controlplane.sandbox.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.sandbox.SandboxInstance;
import com.vibework.controlplane.session.application.command.CreateProjectCommand;
import com.vibework.controlplane.session.application.command.CreateProjectSessionCommand;
import com.vibework.controlplane.session.application.dto.ProjectCardView;
import com.vibework.controlplane.session.application.dto.ProjectListView;
import com.vibework.controlplane.session.application.dto.ProjectSessionView;
import com.vibework.controlplane.session.client.AgentDialogClient;
import com.vibework.controlplane.session.client.AgentDialogSessionResult;
import com.vibework.controlplane.session.client.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.session.domain.AgentSessionRecord;
import com.vibework.controlplane.session.domain.ProjectNotFoundException;
import com.vibework.controlplane.session.domain.ProjectRecord;
import com.vibework.controlplane.session.domain.SandboxBindingRecord;
import com.vibework.controlplane.session.repository.AgentSessionRepository;
import com.vibework.controlplane.session.repository.ProjectRepository;
import com.vibework.controlplane.session.repository.SandboxBindingRepository;
import java.time.Clock;
import java.time.Instant;

public class AgentSessionService {
  private static final String DEFAULT_WORKSPACE_ROOT = "/workspace/projects";
  private static final String DEFAULT_STATE_ROOT = "/workspace/.agent-state";
  private static final ProjectSessionView.RuntimeDefaultsView DEFAULT_RUNTIME_DEFAULTS =
      new ProjectSessionView.RuntimeDefaultsView("default", "acceptEdits", true);
  private static final ProjectSessionView.CapabilitiesView DEFAULT_CAPABILITIES =
      new ProjectSessionView.CapabilitiesView(true, true, true, true, true);

  private final ProjectRepository projectRepository;
  private final AgentSessionRepository agentSessionRepository;
  private final SandboxBindingRepository sandboxBindingRepository;
  private final SandboxGateway sandboxGateway;
  private final AgentDialogClient agentDialogClient;
  private final Clock clock;
  private final boolean skipAgentDialogSession;
  private final String defaultWorkspaceRoot;
  private final String defaultStateRoot;

  public AgentSessionService(
      ProjectRepository projectRepository,
      AgentSessionRepository agentSessionRepository,
      SandboxBindingRepository sandboxBindingRepository,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock
  ) {
    this(
        projectRepository,
        agentSessionRepository,
        sandboxBindingRepository,
        sandboxGateway,
        agentDialogClient,
        clock,
        false,
        DEFAULT_WORKSPACE_ROOT,
        DEFAULT_STATE_ROOT
    );
  }

  public AgentSessionService(
      ProjectRepository projectRepository,
      AgentSessionRepository agentSessionRepository,
      SandboxBindingRepository sandboxBindingRepository,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      boolean skipAgentDialogSession
  ) {
    this(
        projectRepository,
        agentSessionRepository,
        sandboxBindingRepository,
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        DEFAULT_WORKSPACE_ROOT,
        DEFAULT_STATE_ROOT
    );
  }

  public AgentSessionService(
      ProjectRepository projectRepository,
      AgentSessionRepository agentSessionRepository,
      SandboxBindingRepository sandboxBindingRepository,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      boolean skipAgentDialogSession,
      String defaultWorkspaceRoot,
      String defaultStateRoot
  ) {
    this.projectRepository = projectRepository;
    this.agentSessionRepository = agentSessionRepository;
    this.sandboxBindingRepository = sandboxBindingRepository;
    this.sandboxGateway = sandboxGateway;
    this.agentDialogClient = agentDialogClient;
    this.clock = clock;
    this.skipAgentDialogSession = skipAgentDialogSession;
    this.defaultWorkspaceRoot = normalizeWorkspaceRoot(defaultWorkspaceRoot);
    this.defaultStateRoot = normalizeStateRoot(defaultStateRoot);
  }

  public synchronized ProjectCardView createProject(CreateProjectCommand command) {
    Instant now = clock.instant();
    String projectId = Ids.newId("project");
    ProjectRecord project = new ProjectRecord(
        projectId,
        command.name(),
        command.description(),
        command.provider(),
        command.provider().defaultRunnerMode(),
        "workspace_" + projectId,
        "active",
        now,
        now
    );
    projectRepository.save(project);
    return toProjectCard(project);
  }

  public ProjectListView listProjects() {
    return new ProjectListView(projectRepository.findAll().stream().map(this::toProjectCard).toList());
  }

  public ProjectCardView getProject(String projectId) {
    return toProjectCard(requireProject(projectId));
  }

  public synchronized ProjectSessionView createOrGetProjectSession(String projectId, CreateProjectSessionCommand command) {
    ProjectRecord project = requireProject(projectId);
    Instant now = clock.instant();
    AgentSessionRecord existingSession = agentSessionRepository.findByProjectId(projectId).orElse(null);
    boolean replacedPrevious = existingSession != null
        && existingSession.activeBrowserClientId() != null
        && !existingSession.activeBrowserClientId().equals(command.browserClientId());

    AgentSessionRecord session = existingSession;
    if (session == null) {
      session = new AgentSessionRecord(
          Ids.newId("as"),
          projectId,
          project.provider(),
          project.runnerMode(),
          null,
          null,
          "creating",
          null,
          null,
          command.browserClientId(),
          now,
          now,
          now
      );
    } else {
      session = session.withBrowser(command.browserClientId(), now);
    }
    agentSessionRepository.save(session);

    SandboxBindingRecord binding = sandboxBindingRepository.findByProjectId(projectId).orElse(null);
    if (binding == null || !"ready".equals(binding.sandboxStatus()) || session.agentDialogSessionId() == null) {
      String workspacePath = resolveWorkspacePath(projectId, command.workspacePath());
      SandboxInstance sandbox = sandboxGateway.create(new CreateSandboxRequest(
          project.projectId(),
          session.agentSessionId(),
          project.provider(),
          project.runnerMode(),
          workspacePath
      ));
      binding = new SandboxBindingRecord(
          Ids.newId("sbb"),
          projectId,
          session.agentSessionId(),
          sandbox.sandboxId(),
          sandbox.agentDialogBaseUrl(),
          sandbox.workspacePath(),
          sandbox.status(),
          sandbox.expiresAt(),
          null,
          now,
          now
      );
      sandboxBindingRepository.save(binding);
      if (skipAgentDialogSession) {
        session = session.ready("adlg_skipped_" + session.agentSessionId(), null, now);
      } else {
        AgentDialogSessionResult agentDialogSession = agentDialogClient.createSession(
            new CreateAgentDialogSessionRequest(
                sandbox.agentDialogBaseUrl(),
                project.projectId(),
                session.agentSessionId(),
                project.provider(),
                project.runnerMode(),
                sandbox.workspacePath(),
                defaultStateRoot,
                new CreateAgentDialogSessionRequest.RuntimeDefaults(
                    DEFAULT_RUNTIME_DEFAULTS.model(),
                    DEFAULT_RUNTIME_DEFAULTS.permissionMode(),
                    DEFAULT_RUNTIME_DEFAULTS.thinkingEnabled()
                )
            )
        );
        session = session.ready(agentDialogSession.agentDialogSessionId(), agentDialogSession.externalSessionId(), now);
      }
      agentSessionRepository.save(session);
    } else {
      session = session.withBrowser(command.browserClientId(), now);
      agentSessionRepository.save(session);
    }

    return toProjectSessionView(project, session, binding, command.browserClientId(), replacedPrevious);
  }

  public ProjectSessionView getProjectSession(String projectId) {
    ProjectRecord project = requireProject(projectId);
    AgentSessionRecord session = agentSessionRepository.findByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SESSION_NOT_STARTED"));
    SandboxBindingRecord binding = sandboxBindingRepository.findByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SANDBOX_NOT_STARTED"));
    return toProjectSessionView(project, session, binding, session.activeBrowserClientId(), false);
  }

  public Object listFiles(String projectId) {
    requireProject(projectId);
    return new FileListView(projectId, sandboxBindingRepository.findByProjectId(projectId).map(SandboxBindingRecord::workspacePath).orElse(null));
  }

  public Object readFile(String projectId, String path) {
    requireProject(projectId);
    return new FileReadView(path, "");
  }

  private ProjectRecord requireProject(String projectId) {
    return projectRepository.findById(projectId).orElseThrow(() -> new ProjectNotFoundException(projectId));
  }

  private ProjectCardView toProjectCard(ProjectRecord project) {
    String sandboxStatus = sandboxBindingRepository.findByProjectId(project.projectId())
        .map(SandboxBindingRecord::sandboxStatus)
        .orElse("not_started");
    String lastError = sandboxBindingRepository.findByProjectId(project.projectId())
        .map(SandboxBindingRecord::lastError)
        .orElse(null);
    return new ProjectCardView(
        project.projectId(),
        project.name(),
        project.description(),
        project.provider(),
        project.runnerMode(),
        project.status(),
        sandboxStatus,
        lastError,
        project.updatedAt()
    );
  }

  private ProjectSessionView toProjectSessionView(
      ProjectRecord project,
      AgentSessionRecord session,
      SandboxBindingRecord binding,
      String browserClientId,
      boolean replacedPrevious
  ) {
    return new ProjectSessionView(
        new ProjectSessionView.ProjectView(project.projectId(), project.name(), project.provider(), project.runnerMode(), project.status()),
        new ProjectSessionView.SessionView(
            session.agentSessionId(),
            session.agentDialogSessionId(),
            session.provider(),
            session.runnerMode(),
            session.sessionStatus(),
            session.externalSessionId(),
            session.lastActiveAt()
        ),
        new ProjectSessionView.SandboxView(
            binding.opensandboxId(),
            binding.sandboxStatus(),
            binding.workspacePath(),
            binding.agentDialogBaseUrl(),
            binding.expiresAt()
        ),
        DEFAULT_RUNTIME_DEFAULTS,
        DEFAULT_CAPABILITIES,
        new ProjectSessionView.RuntimeAccessView("none"),
        new ProjectSessionView.BrowserLeaseView(browserClientId, replacedPrevious)
    );
  }

  public record FileListView(String projectId, String workspacePath) {}

  public record FileReadView(String path, String content) {}

  private String resolveWorkspacePath(String projectId, String requestedWorkspacePath) {
    if (requestedWorkspacePath != null && !requestedWorkspacePath.isBlank()) {
      return requestedWorkspacePath;
    }
    return defaultWorkspaceRoot + "/" + projectId;
  }

  private String normalizeWorkspaceRoot(String workspaceRoot) {
    if (workspaceRoot == null || workspaceRoot.isBlank()) {
      return DEFAULT_WORKSPACE_ROOT;
    }
    String normalized = workspaceRoot.trim();
    if (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized.isBlank() ? DEFAULT_WORKSPACE_ROOT : normalized;
  }

  private String normalizeStateRoot(String stateRoot) {
    if (stateRoot == null || stateRoot.isBlank()) {
      return DEFAULT_STATE_ROOT;
    }
    String normalized = stateRoot.trim();
    if (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized.isBlank() ? DEFAULT_STATE_ROOT : normalized;
  }
}
