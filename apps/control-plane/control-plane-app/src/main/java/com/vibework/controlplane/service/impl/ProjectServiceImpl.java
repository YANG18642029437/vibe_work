package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.common.Ids;
import com.vibework.controlplane.common.exception.ProjectNotFoundException;
import com.vibework.controlplane.config.AgentSessionDefaults;
import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.domain.entity.AgentSession;
import com.vibework.controlplane.domain.entity.Project;
import com.vibework.controlplane.domain.entity.SandboxBinding;
import com.vibework.controlplane.domain.vo.FileListView;
import com.vibework.controlplane.domain.vo.FileReadView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import com.vibework.controlplane.agentdialog.AgentDialogClient;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import com.vibework.controlplane.sandbox.interfaces.WorkspaceProvisioner;
import com.vibework.controlplane.service.ProjectService;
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
  private final WorkspaceProvisioner workspaceProvisioner;
  private final boolean provisionWorkspaceBeforeSession;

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
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT,
        WorkspaceProvisioner.NOOP,
        false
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
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT,
        WorkspaceProvisioner.NOOP,
        false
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
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT,
        WorkspaceProvisioner.NOOP,
        false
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
      int defaultPreviewPort,
      WorkspaceProvisioner workspaceProvisioner,
      boolean provisionWorkspaceBeforeSession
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
    this.workspaceProvisioner = workspaceProvisioner == null ? WorkspaceProvisioner.NOOP : workspaceProvisioner;
    this.provisionWorkspaceBeforeSession = provisionWorkspaceBeforeSession;
  }

  @Override
  public synchronized ProjectCardView createProject(CreateProjectCommand command) {
    Instant now = clock.instant();
    String projectId = Ids.newId("project");
    String workspaceKey = Ids.newId("ws");
    Project project = new Project(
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
        .selectList(new LambdaQueryWrapper<Project>().orderByDesc(Project::getUpdatedAt))
        .stream()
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
    Project project = requireProject(projectId);
    Instant now = clock.instant();
    AgentSession existingSession = findAgentSessionByProjectId(projectId).orElse(null);
    boolean replacedPrevious = existingSession != null
        && existingSession.getActiveBrowserClientId() != null
        && !existingSession.getActiveBrowserClientId().equals(command.browserClientId());

    AgentSession session = existingSession;
    if (session == null) {
      session = new AgentSession(
          Ids.newId("as"),
          projectId,
          project.getProvider(),
          project.getRunnerMode(),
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

    SandboxBinding binding = findSandboxBindingByProjectId(projectId).orElse(null);
    if (binding != null && "ready".equals(binding.getSandboxStatus())) {
      try {
        SandboxInstance inspected = sandboxGateway.inspect(binding.getOpensandboxId());
        String inspectedStatus = inspected.status() == null ? "creating" : inspected.status();
        binding.setSandboxStatus(inspectedStatus);
        if (inspected.agentDialogBaseUrl() != null && !inspected.agentDialogBaseUrl().isBlank()) {
          binding.setAgentDialogBaseUrl(inspected.agentDialogBaseUrl());
        }
        if (inspected.expiresAt() != null) {
          binding.setExpiresAt(inspected.expiresAt());
        }
        binding.setLastError("ready".equals(inspectedStatus) ? null : "SANDBOX_NOT_READY:" + inspectedStatus);
        binding.setUpdatedAt(now);
        upsertSandboxBinding(binding);
      } catch (RuntimeException exception) {
        binding.setSandboxStatus("creating");
        binding.setLastError("SANDBOX_INSPECT_FAILED:" + exception.getMessage());
        binding.setUpdatedAt(now);
        upsertSandboxBinding(binding);
      }
    }
    boolean sandboxRecreated = false;
    if (binding == null || !"ready".equals(binding.getSandboxStatus())) {
      String workspacePath = resolveWorkspacePath(project, command.workspacePath());
      if (provisionWorkspaceBeforeSession) {
        workspaceProvisioner.ensureWorkspaceReady(workspacePath, resolveStateRoot(project, workspacePath));
      }
      SandboxInstance sandbox = sandboxGateway.create(new CreateSandboxRequest(
          project.getProjectId(),
          session.getAgentSessionId(),
          project.getProvider(),
          project.getRunnerMode(),
          workspacePath
      ));
      if (binding == null) {
        binding = new SandboxBinding(
            Ids.newId("sbb"),
            projectId,
            session.getAgentSessionId(),
            sandbox.sandboxId(),
            sandbox.agentDialogBaseUrl(),
            sandbox.workspacePath(),
            sandbox.status(),
            sandbox.expiresAt(),
            null,
            now,
            now
        );
      } else {
        if (binding.getBindingId() == null || binding.getBindingId().isBlank()) {
          binding.setBindingId(Ids.newId("sbb"));
        }
        binding.setAgentSessionId(session.getAgentSessionId());
        binding.setOpensandboxId(sandbox.sandboxId());
        binding.setAgentDialogBaseUrl(sandbox.agentDialogBaseUrl());
        binding.setWorkspacePath(sandbox.workspacePath());
        binding.setSandboxStatus(sandbox.status());
        binding.setExpiresAt(sandbox.expiresAt());
        binding.setLastError(null);
        if (binding.getCreatedAt() == null) {
          binding.setCreatedAt(now);
        }
        binding.setUpdatedAt(now);
      }
      upsertSandboxBinding(binding);
      sandboxRecreated = true;
    }

    if (skipAgentDialogSession) {
      if (session.getAgentDialogSessionId() == null) {
        session = session.ready("adlg_skipped_" + session.getAgentSessionId(), null, now);
      }
      upsertAgentSession(session);
    } else {
      String requestedSessionId = sandboxRecreated ? null : session.getAgentDialogSessionId();
      String restorePolicy = requestedSessionId == null ? "create" : "restore_or_create";
      String stateRoot = resolveStateRoot(project, binding.getWorkspacePath());
      AgentDialogSessionResult agentDialogSession = agentDialogClient.createSession(
          new CreateAgentDialogSessionRequest(
              binding.getAgentDialogBaseUrl(),
              project.getProjectId(),
              session.getAgentSessionId(),
              project.getProvider(),
              project.getRunnerMode(),
              binding.getWorkspacePath(),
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
    Project project = requireProject(projectId);
    AgentSession session = findAgentSessionByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SESSION_NOT_STARTED"));
    SandboxBinding binding = findSandboxBindingByProjectId(projectId)
        .orElseThrow(() -> new ProjectNotFoundException(projectId + ":SANDBOX_NOT_STARTED"));
    return toProjectSessionView(project, session, binding, session.getActiveBrowserClientId(), false);
  }

  @Override
  public ProjectPreviewView getPreview(String projectId, Integer requestedPort) {
    requireProject(projectId);
    int previewPort = requestedPort == null ? defaultPreviewPort : normalizePreviewPort(requestedPort);
    SandboxBinding binding = findSandboxBindingByProjectId(projectId).orElse(null);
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
    if (!"ready".equals(binding.getSandboxStatus())) {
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

    PreviewDescriptor preview = sandboxGateway.getPreview(new PreviewRequest(binding.getOpensandboxId(), previewPort));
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
    return new FileListView(projectId, findSandboxBindingByProjectId(projectId).map(SandboxBinding::getWorkspacePath).orElse(null));
  }

  @Override
  public Object readFile(String projectId, String path) {
    requireProject(projectId);
    return new FileReadView(path, "");
  }

  private Project requireProject(String projectId) {
    return Optional.ofNullable(projectMapper.selectById(projectId))
        .orElseThrow(() -> new ProjectNotFoundException(projectId));
  }

  private ProjectCardView toProjectCard(Project project) {
    Optional<SandboxBinding> binding = findSandboxBindingByProjectId(project.getProjectId());
    String sandboxStatus = binding
        .map(SandboxBinding::getSandboxStatus)
        .orElse("not_started");
    String lastError = binding
        .map(SandboxBinding::getLastError)
        .orElse(null);
    return new ProjectCardView(
        project.getProjectId(),
        project.getName(),
        project.getDescription(),
        project.getProvider(),
        project.getRunnerMode(),
        project.getStatus(),
        sandboxStatus,
        lastError,
        project.getUpdatedAt()
    );
  }

  private ProjectSessionView toProjectSessionView(
      Project project,
      AgentSession session,
      SandboxBinding binding,
      String browserClientId,
    boolean replacedPrevious
  ) {
    return new ProjectSessionView(
        new ProjectSessionView.ProjectView(project.getProjectId(), project.getName(), project.getProvider(), project.getRunnerMode(), project.getStatus()),
        new ProjectSessionView.SessionView(
            session.getAgentSessionId(),
            session.getAgentDialogSessionId(),
            session.getProvider(),
            session.getRunnerMode(),
            session.getSessionStatus(),
            session.getExternalSessionId(),
            session.getLastActiveAt()
        ),
        new ProjectSessionView.SandboxView(
            binding.getOpensandboxId(),
            binding.getSandboxStatus(),
            binding.getWorkspacePath(),
            binding.getAgentDialogBaseUrl(),
            binding.getExpiresAt()
        ),
        DEFAULT_RUNTIME_DEFAULTS,
        DEFAULT_CAPABILITIES,
        new ProjectSessionView.RuntimeAccessView("none"),
        new ProjectSessionView.BrowserLeaseView(browserClientId, replacedPrevious)
    );
  }

  private Optional<AgentSession> findAgentSessionByProjectId(String projectId) {
    AgentSession session = agentSessionMapper.selectOne(
        new LambdaQueryWrapper<AgentSession>().eq(AgentSession::getProjectId, projectId)
    );
    return Optional.ofNullable(session);
  }

  private Optional<SandboxBinding> findSandboxBindingByProjectId(String projectId) {
    SandboxBinding binding = sandboxBindingMapper.selectOne(
        new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId)
    );
    return Optional.ofNullable(binding);
  }

  private void upsertProject(Project project) {
    if (projectMapper.updateById(project) == 0) {
      projectMapper.insert(project);
    }
  }

  private void upsertAgentSession(AgentSession session) {
    if (agentSessionMapper.updateById(session) == 0) {
      agentSessionMapper.insert(session);
    }
  }

  private void upsertSandboxBinding(SandboxBinding binding) {
    if (sandboxBindingMapper.updateById(binding) == 0) {
      sandboxBindingMapper.insert(binding);
    }
  }

  private String resolveWorkspacePath(Project project, String requestedWorkspacePath) {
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

  private String resolveStateRoot(Project project, String workspacePath) {
    if (workspacePath != null && !workspacePath.isBlank()) {
      return workspacePath + "/.agent-state";
    }
    return defaultStateRoot + "/" + resolveWorkspaceKey(project);
  }

  private int normalizePreviewPort(int port) {
    return Math.max(port, 0);
  }

  private String resolveWorkspaceKey(Project project) {
    String key = project.getWorkspaceKey();
    if (key == null || key.isBlank()) {
      return "ws_" + fallbackKeyFromProjectId(project.getProjectId());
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
