package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.common.Ids;
import com.vibework.controlplane.common.exception.ProjectNotFoundException;
import com.vibework.controlplane.config.AgentSessionDefaults;
import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.domain.entity.AgentSessionRecord;
import com.vibework.controlplane.domain.entity.ProjectRecord;
import com.vibework.controlplane.domain.entity.SandboxBindingRecord;
import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.domain.vo.FileListView;
import com.vibework.controlplane.domain.vo.FileReadView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import com.vibework.controlplane.sandbox.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.PreviewDescriptor;
import com.vibework.controlplane.sandbox.PreviewRequest;
import com.vibework.controlplane.sandbox.SandboxGateway;
import com.vibework.controlplane.sandbox.SandboxInstance;
import com.vibework.controlplane.service.ProjectService;
import com.vibework.controlplane.interfaces.AgentDialogClient;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.mapper.model.AgentSessionPO;
import com.vibework.controlplane.mapper.model.ProjectPO;
import com.vibework.controlplane.mapper.model.SandboxBindingPO;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public class ProjectServiceImpl implements ProjectService {
  private static final ProjectSessionView.RuntimeDefaultsView DEFAULT_RUNTIME_DEFAULTS =
      new ProjectSessionView.RuntimeDefaultsView("gpt-5.5", "acceptEdits", true);
  private static final ProjectSessionView.CapabilitiesView DEFAULT_CAPABILITIES =
      new ProjectSessionView.CapabilitiesView(true, true, true, true, true);

  private final ProjectMapper projectMapper;
  private final AgentSessionMapper agentSessionMapper;
  private final SandboxBindingMapper sandboxBindingMapper;
  private final SandboxGateway sandboxGateway;
  private final AgentDialogClient agentDialogClient;
  private final Clock clock;
  private final boolean skipAgentDialogSession;
  private final String defaultWorkspaceRoot;
  private final String defaultStateRoot;
  private final int defaultPreviewPort;

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock
  ) {
    this(
        projectMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxGateway,
        agentDialogClient,
        clock,
        false,
        AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT,
        AgentSessionDefaults.DEFAULT_STATE_ROOT,
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT
    );
  }

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      boolean skipAgentDialogSession
  ) {
    this(
        projectMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT,
        AgentSessionDefaults.DEFAULT_STATE_ROOT,
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT
    );
  }

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      boolean skipAgentDialogSession,
      String defaultWorkspaceRoot,
      String defaultStateRoot
  ) {
    this(
        projectMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxGateway,
        agentDialogClient,
        clock,
        skipAgentDialogSession,
        defaultWorkspaceRoot,
        defaultStateRoot,
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT
    );
  }

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      Clock clock,
      boolean skipAgentDialogSession,
      String defaultWorkspaceRoot,
      String defaultStateRoot,
      int defaultPreviewPort
  ) {
    this.projectMapper = projectMapper;
    this.agentSessionMapper = agentSessionMapper;
    this.sandboxBindingMapper = sandboxBindingMapper;
    this.sandboxGateway = sandboxGateway;
    this.agentDialogClient = agentDialogClient;
    this.clock = clock;
    this.skipAgentDialogSession = skipAgentDialogSession;
    this.defaultWorkspaceRoot = normalizeWorkspaceRoot(defaultWorkspaceRoot);
    this.defaultStateRoot = normalizeStateRoot(defaultStateRoot);
    this.defaultPreviewPort = normalizePreviewPort(defaultPreviewPort);
  }

  @Override
  public synchronized ProjectCardView createProject(CreateProjectCommand command) {
    Instant now = clock.instant();
    String projectId = Ids.newId("project");
    String workspaceKey = Ids.newId("ws");
    ProjectRecord project = new ProjectRecord(
        projectId,
        command.name(),
        command.description(),
        command.provider(),
        command.provider().defaultRunnerMode(),
        workspaceKey,
        "active",
        now,
        now
    );
    upsertProject(project);
    return toProjectCard(project);
  }

  @Override
  public ProjectListView listProjects() {
    List<ProjectCardView> items = projectMapper
        .selectList(new LambdaQueryWrapper<ProjectPO>().orderByDesc(ProjectPO::getUpdatedAt))
        .stream()
        .map(this::toProjectRecord)
        .map(this::toProjectCard)
        .toList();
    return new ProjectListView(items);
  }

  @Override
  public ProjectCardView getProject(String projectId) {
    return toProjectCard(requireProject(projectId));
  }

  @Override
  public synchronized ProjectSessionView createOrGetSession(String projectId, CreateProjectSessionCommand command) {
    ProjectRecord project = requireProject(projectId);
    Instant now = clock.instant();
    AgentSessionRecord existingSession = findAgentSessionByProjectId(projectId).orElse(null);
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
    upsertAgentSession(session);

    SandboxBindingRecord binding = findSandboxBindingByProjectId(projectId).orElse(null);
    boolean sandboxRecreated = false;
    if (binding == null || !"ready".equals(binding.sandboxStatus())) {
      String workspacePath = resolveWorkspacePath(project, command.workspacePath());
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
      upsertSandboxBinding(binding);
      sandboxRecreated = true;
    }

    if (skipAgentDialogSession) {
      if (session.agentDialogSessionId() == null) {
        session = session.ready("adlg_skipped_" + session.agentSessionId(), null, now);
      }
      upsertAgentSession(session);
    } else {
      String requestedSessionId = sandboxRecreated ? null : session.agentDialogSessionId();
      String restorePolicy = requestedSessionId == null ? "create" : "restore_or_create";
      String stateRoot = resolveStateRoot(project, binding.workspacePath());
      AgentDialogSessionResult agentDialogSession = agentDialogClient.createSession(
          new CreateAgentDialogSessionRequest(
              binding.agentDialogBaseUrl(),
              project.projectId(),
              session.agentSessionId(),
              project.provider(),
              project.runnerMode(),
              binding.workspacePath(),
              stateRoot,
              new CreateAgentDialogSessionRequest.RuntimeDefaults(
                  DEFAULT_RUNTIME_DEFAULTS.model(),
                  DEFAULT_RUNTIME_DEFAULTS.permissionMode(),
                  DEFAULT_RUNTIME_DEFAULTS.thinkingEnabled()
              ),
              requestedSessionId,
              restorePolicy
          )
      );
      session = session.ready(agentDialogSession.agentDialogSessionId(), agentDialogSession.externalSessionId(), now);
      upsertAgentSession(session);
    }

    return toProjectSessionView(project, session, binding, command.browserClientId(), replacedPrevious);
  }

  @Override
  public ProjectSessionView getSession(String projectId) {
    ProjectRecord project = requireProject(projectId);
    AgentSessionRecord session = findAgentSessionByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SESSION_NOT_STARTED"));
    SandboxBindingRecord binding = findSandboxBindingByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SANDBOX_NOT_STARTED"));
    return toProjectSessionView(project, session, binding, session.activeBrowserClientId(), false);
  }

  @Override
  public ProjectPreviewView getPreview(String projectId, Integer requestedPort) {
    requireProject(projectId);
    int previewPort = requestedPort == null ? defaultPreviewPort : normalizePreviewPort(requestedPort);
    SandboxBindingRecord binding = findSandboxBindingByProjectId(projectId).orElse(null);
    if (binding == null) {
      return new ProjectPreviewView(
          projectId,
          "not_configured",
          previewPort > 0 ? previewPort : null,
          null,
          "configured",
          clock.instant(),
          "SANDBOX_NOT_STARTED"
      );
    }
    if (!"ready".equals(binding.sandboxStatus())) {
      return new ProjectPreviewView(
          projectId,
          "starting",
          previewPort > 0 ? previewPort : null,
          null,
          "sandbox_status",
          clock.instant(),
          "SANDBOX_NOT_READY"
      );
    }

    PreviewDescriptor preview = sandboxGateway.getPreview(new PreviewRequest(binding.opensandboxId(), previewPort));
    return new ProjectPreviewView(
        projectId,
        preview.status(),
        preview.port(),
        preview.url(),
        preview.source(),
        preview.checkedAt(),
        preview.message()
    );
  }

  @Override
  public Object listFiles(String projectId) {
    requireProject(projectId);
    return new FileListView(projectId, findSandboxBindingByProjectId(projectId).map(SandboxBindingRecord::workspacePath).orElse(null));
  }

  @Override
  public Object readFile(String projectId, String path) {
    requireProject(projectId);
    return new FileReadView(path, "");
  }

  private ProjectRecord requireProject(String projectId) {
    return Optional.ofNullable(projectMapper.selectById(projectId))
        .map(this::toProjectRecord)
        .orElseThrow(() -> new ProjectNotFoundException(projectId));
  }

  private ProjectCardView toProjectCard(ProjectRecord project) {
    Optional<SandboxBindingRecord> binding = findSandboxBindingByProjectId(project.projectId());
    String sandboxStatus = binding
        .map(SandboxBindingRecord::sandboxStatus)
        .orElse("not_started");
    String lastError = binding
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

  private Optional<AgentSessionRecord> findAgentSessionByProjectId(String projectId) {
    AgentSessionPO sessionPO = agentSessionMapper.selectOne(
        new LambdaQueryWrapper<AgentSessionPO>().eq(AgentSessionPO::getProjectId, projectId)
    );
    return Optional.ofNullable(sessionPO).map(this::toAgentSessionRecord);
  }

  private Optional<SandboxBindingRecord> findSandboxBindingByProjectId(String projectId) {
    SandboxBindingPO bindingPO = sandboxBindingMapper.selectOne(
        new LambdaQueryWrapper<SandboxBindingPO>().eq(SandboxBindingPO::getProjectId, projectId)
    );
    return Optional.ofNullable(bindingPO).map(this::toSandboxBindingRecord);
  }

  private void upsertProject(ProjectRecord project) {
    ProjectPO persistence = toProjectPO(project);
    if (projectMapper.updateById(persistence) == 0) {
      projectMapper.insert(persistence);
    }
  }

  private void upsertAgentSession(AgentSessionRecord session) {
    AgentSessionPO persistence = toAgentSessionPO(session);
    if (agentSessionMapper.updateById(persistence) == 0) {
      agentSessionMapper.insert(persistence);
    }
  }

  private void upsertSandboxBinding(SandboxBindingRecord binding) {
    SandboxBindingPO persistence = toSandboxBindingPO(binding);
    if (sandboxBindingMapper.updateById(persistence) == 0) {
      sandboxBindingMapper.insert(persistence);
    }
  }

  private ProjectRecord toProjectRecord(ProjectPO project) {
    return new ProjectRecord(
        project.getProjectId(),
        project.getName(),
        project.getDescription(),
        Provider.fromWireValue(project.getProvider()),
        project.getRunnerMode(),
        project.getWorkspaceKey(),
        project.getStatus(),
        project.getCreatedAt(),
        project.getUpdatedAt()
    );
  }

  private ProjectPO toProjectPO(ProjectRecord project) {
    return new ProjectPO(
        project.projectId(),
        project.name(),
        project.description(),
        project.provider().wireValue(),
        project.runnerMode(),
        project.workspaceKey(),
        project.status(),
        project.createdAt(),
        project.updatedAt()
    );
  }

  private AgentSessionRecord toAgentSessionRecord(AgentSessionPO session) {
    return new AgentSessionRecord(
        session.getAgentSessionId(),
        session.getProjectId(),
        Provider.fromWireValue(session.getProvider()),
        session.getRunnerMode(),
        session.getAgentDialogSessionId(),
        session.getExternalSessionId(),
        session.getSessionStatus(),
        session.getLastError(),
        session.getLastActiveAt(),
        session.getActiveBrowserClientId(),
        session.getBrowserConnectedAt(),
        session.getCreatedAt(),
        session.getUpdatedAt()
    );
  }

  private AgentSessionPO toAgentSessionPO(AgentSessionRecord session) {
    return new AgentSessionPO(
        session.agentSessionId(),
        session.projectId(),
        session.provider().wireValue(),
        session.runnerMode(),
        session.agentDialogSessionId(),
        session.externalSessionId(),
        session.sessionStatus(),
        session.lastError(),
        session.lastActiveAt(),
        session.activeBrowserClientId(),
        session.browserConnectedAt(),
        session.createdAt(),
        session.updatedAt()
    );
  }

  private SandboxBindingRecord toSandboxBindingRecord(SandboxBindingPO binding) {
    return new SandboxBindingRecord(
        binding.getBindingId(),
        binding.getProjectId(),
        binding.getAgentSessionId(),
        binding.getOpensandboxId(),
        binding.getAgentDialogBaseUrl(),
        binding.getWorkspacePath(),
        binding.getSandboxStatus(),
        binding.getExpiresAt(),
        binding.getLastError(),
        binding.getCreatedAt(),
        binding.getUpdatedAt()
    );
  }

  private SandboxBindingPO toSandboxBindingPO(SandboxBindingRecord binding) {
    return new SandboxBindingPO(
        binding.bindingId(),
        binding.projectId(),
        binding.agentSessionId(),
        binding.opensandboxId(),
        binding.agentDialogBaseUrl(),
        binding.workspacePath(),
        binding.sandboxStatus(),
        binding.expiresAt(),
        binding.lastError(),
        binding.createdAt(),
        binding.updatedAt()
    );
  }

  private String resolveWorkspacePath(ProjectRecord project, String requestedWorkspacePath) {
    if (requestedWorkspacePath != null && !requestedWorkspacePath.isBlank()) {
      return requestedWorkspacePath;
    }
    return defaultWorkspaceRoot + "/" + resolveWorkspaceKey(project);
  }

  private String normalizeWorkspaceRoot(String workspaceRoot) {
    if (workspaceRoot == null || workspaceRoot.isBlank()) {
      return AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT;
    }
    String normalized = workspaceRoot.trim();
    if (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized.isBlank() ? AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT : normalized;
  }

  private String normalizeStateRoot(String stateRoot) {
    if (stateRoot == null || stateRoot.isBlank()) {
      return AgentSessionDefaults.DEFAULT_STATE_ROOT;
    }
    String normalized = stateRoot.trim();
    if (normalized.endsWith("/")) {
      normalized = normalized.substring(0, normalized.length() - 1);
    }
    return normalized.isBlank() ? AgentSessionDefaults.DEFAULT_STATE_ROOT : normalized;
  }

  private String resolveStateRoot(ProjectRecord project, String workspacePath) {
    if (workspacePath != null && !workspacePath.isBlank()) {
      return workspacePath + "/.agent-state";
    }
    return defaultStateRoot + "/" + resolveWorkspaceKey(project);
  }

  private int normalizePreviewPort(int port) {
    return Math.max(port, 0);
  }

  private String resolveWorkspaceKey(ProjectRecord project) {
    String key = project.workspaceKey();
    if (key == null || key.isBlank()) {
      return "ws_" + fallbackKeyFromProjectId(project.projectId());
    }

    String normalized = key.trim();
    if (normalized.startsWith("workspace_project_")) {
      return "ws_" + normalized.substring("workspace_project_".length());
    }
    if (normalized.startsWith("project_")) {
      return "ws_" + normalized.substring("project_".length());
    }
    return normalized;
  }

  private String fallbackKeyFromProjectId(String projectId) {
    if (projectId == null || projectId.isBlank()) {
      return Ids.newId("tmp");
    }
    if (projectId.startsWith("project_")) {
      return projectId.substring("project_".length());
    }
    return projectId;
  }
}
