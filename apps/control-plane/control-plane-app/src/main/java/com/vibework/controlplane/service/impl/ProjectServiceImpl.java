package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.vibework.controlplane.common.Ids;
import com.vibework.controlplane.common.exception.BizException;
import com.vibework.controlplane.common.exception.ProjectNotFoundException;
import com.vibework.controlplane.config.AgentSessionDefaults;
import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.dto.AgentDialogEventBatchRequest;
import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.entity.AgentSession;
import com.vibework.controlplane.domain.entity.GitCredential;
import com.vibework.controlplane.domain.entity.Project;
import com.vibework.controlplane.domain.entity.SandboxBinding;
import com.vibework.controlplane.domain.entity.SandboxRuntimeConfig;
import com.vibework.controlplane.domain.vo.FileListView;
import com.vibework.controlplane.domain.vo.FileReadView;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectRuntimeView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import com.vibework.controlplane.agentdialog.AgentDialogClient;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.GitCredentialMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.mapper.SandboxRuntimeConfigMapper;
import com.vibework.controlplane.security.SecretCipher;
import com.vibework.controlplane.sandbox.domain.bo.SandboxInstance;
import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import com.vibework.controlplane.sandbox.domain.dto.PreviewRequest;
import com.vibework.controlplane.sandbox.domain.vo.PreviewDescriptor;
import com.vibework.controlplane.sandbox.interfaces.SandboxGateway;
import com.vibework.controlplane.sandbox.interfaces.WorkspaceProvisioner;
import com.vibework.controlplane.service.ProjectService;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

public class ProjectServiceImpl implements ProjectService {
  private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
  private static final ProjectSessionView.RuntimeDefaultsView DEFAULT_RUNTIME_DEFAULTS =
      new ProjectSessionView.RuntimeDefaultsView("gpt-5.5", "acceptEdits", true);
  private static final ProjectSessionView.CapabilitiesView DEFAULT_CAPABILITIES =
      new ProjectSessionView.CapabilitiesView(true, true, true, true, true);

  private final ProjectMapper projectMapper;
  private final GitCredentialMapper gitCredentialMapper;
  private final AgentSessionMapper agentSessionMapper;
  private final SandboxBindingMapper sandboxBindingMapper;
  private final SandboxRuntimeConfigMapper sandboxRuntimeConfigMapper;
  private final SandboxGateway sandboxGateway;
  private final AgentDialogClient agentDialogClient;
  private final SecretCipher secretCipher;
  private final Clock clock;
  private final String defaultWorkspaceRoot;
  private final String defaultStateRoot;
  private final int defaultPreviewPort;
  private final WorkspaceProvisioner workspaceProvisioner;
  private final boolean provisionWorkspaceBeforeSession;
  private final boolean singleWorkspaceRoot;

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
        null,
        agentSessionMapper,
        sandboxBindingMapper,
        null,
        sandboxGateway,
        agentDialogClient,
        null,
        clock,
        AgentSessionDefaults.DEFAULT_WORKSPACE_ROOT,
        AgentSessionDefaults.DEFAULT_STATE_ROOT,
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT,
        WorkspaceProvisioner.NOOP,
        false,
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
      String defaultWorkspaceRoot,
      String defaultStateRoot
  ) {
    this(
        projectMapper,
        null,
        agentSessionMapper,
        sandboxBindingMapper,
        null,
        sandboxGateway,
        agentDialogClient,
        null,
        clock,
        defaultWorkspaceRoot,
        defaultStateRoot,
        AgentSessionDefaults.DEFAULT_PREVIEW_PORT,
        WorkspaceProvisioner.NOOP,
        false,
        false
    );
  }

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      GitCredentialMapper gitCredentialMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxRuntimeConfigMapper sandboxRuntimeConfigMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      SecretCipher secretCipher,
      Clock clock,
      String defaultWorkspaceRoot,
      String defaultStateRoot,
      int defaultPreviewPort,
      WorkspaceProvisioner workspaceProvisioner,
      boolean provisionWorkspaceBeforeSession
  ) {
    this(
        projectMapper,
        gitCredentialMapper,
        agentSessionMapper,
        sandboxBindingMapper,
        sandboxRuntimeConfigMapper,
        sandboxGateway,
        agentDialogClient,
        secretCipher,
        clock,
        defaultWorkspaceRoot,
        defaultStateRoot,
        defaultPreviewPort,
        workspaceProvisioner,
        provisionWorkspaceBeforeSession,
        false
    );
  }

  public ProjectServiceImpl(
      ProjectMapper projectMapper,
      GitCredentialMapper gitCredentialMapper,
      AgentSessionMapper agentSessionMapper,
      SandboxBindingMapper sandboxBindingMapper,
      SandboxRuntimeConfigMapper sandboxRuntimeConfigMapper,
      SandboxGateway sandboxGateway,
      AgentDialogClient agentDialogClient,
      SecretCipher secretCipher,
      Clock clock,
      String defaultWorkspaceRoot,
      String defaultStateRoot,
      int defaultPreviewPort,
      WorkspaceProvisioner workspaceProvisioner,
      boolean provisionWorkspaceBeforeSession,
      boolean singleWorkspaceRoot
  ) {
    this.projectMapper = projectMapper;
    this.gitCredentialMapper = gitCredentialMapper;
    this.agentSessionMapper = agentSessionMapper;
    this.sandboxBindingMapper = sandboxBindingMapper;
    this.sandboxRuntimeConfigMapper = sandboxRuntimeConfigMapper;
    this.sandboxGateway = sandboxGateway;
    this.agentDialogClient = agentDialogClient;
    this.secretCipher = secretCipher;
    this.clock = clock;
    this.defaultWorkspaceRoot = normalizeWorkspaceRoot(defaultWorkspaceRoot);
    this.defaultStateRoot = normalizeStateRoot(defaultStateRoot);
    this.defaultPreviewPort = normalizePreviewPort(defaultPreviewPort);
    this.workspaceProvisioner = workspaceProvisioner == null ? WorkspaceProvisioner.NOOP : workspaceProvisioner;
    this.provisionWorkspaceBeforeSession = provisionWorkspaceBeforeSession;
    this.singleWorkspaceRoot = singleWorkspaceRoot;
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
        null,
        "origin",
        null,
        "none",
        null,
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
  public synchronized void deleteProject(String projectId) {
    requireProject(projectId);
    Instant now = clock.instant();
    SandboxBinding binding = findSandboxBindingByProjectId(projectId).orElse(null);
    if (binding != null) {
      cleanupSandboxRuntime(binding, now);
      cleanupPersistentStorage(binding, now);
    }
    deleteProjectMetadata(projectId);
  }

  @Override
  public GitRemoteConfigView getGitRemoteConfig(String projectId) {
    return toGitRemoteConfigView(requireProject(projectId));
  }

  @Override
  public synchronized GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request) {
    Project project = requireProject(projectId);
    Instant now = clock.instant();
    String credentialRef = project.getGitCredentialRef();
    String credentialType = defaultString(request.credentialType(), "none");

    if (request.credentialSecret() != null && !request.credentialSecret().isBlank()) {
      ensureCredentialServices();
      credentialRef = Ids.newId("gitcred");
      SecretCipher.EncryptedSecret encrypted = secretCipher.encrypt(request.credentialSecret());
      GitCredential credential = new GitCredential(
          credentialRef,
          projectId,
          credentialType,
          blankToNull(request.username()),
          encrypted.ciphertext(),
          encrypted.nonce(),
          encrypted.keyId(),
          toSecretHint(request.credentialSecret()),
          now,
          now
      );
      gitCredentialMapper.insert(credential);
    }

    project.setGitRemoteUrl(blankToNull(request.remoteUrl()));
    project.setGitRemoteName(defaultString(request.remoteName(), "origin"));
    project.setGitCredentialRef(credentialRef);
    project.setGitCredentialType(credentialType);
    project.setGitRemoteConfiguredAt(now);
    project.setUpdatedAt(now);
    upsertProject(project);
    return toGitRemoteConfigView(project);
  }

  @Override
  public synchronized ProjectRuntimeView createOrGetRuntime(String projectId, CreateProjectSessionCommand command) {
    Project project = requireProject(projectId);
    Instant now = clock.instant();
    String workspacePath = resolveWorkspacePath(project, command.workspacePath());
    SandboxBinding binding = ensureSandboxRuntime(project, runtimeBindingOwnerId(project), workspacePath, now);
    return toProjectRuntimeView(project, binding);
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

    String workspacePath = resolveWorkspacePath(project, command.workspacePath());
    SandboxBinding binding = ensureSandboxRuntime(project, session.getAgentSessionId(), workspacePath, now);

    String requestedSessionId = session.getAgentDialogSessionId();
    String restorePolicy = requestedSessionId == null ? "create" : "restore_or_create";
    String stateRoot = resolveStateRoot(project, binding.getWorkspacePath());
    AgentDialogSessionResult agentDialogSession;
    try {
      agentDialogSession = agentDialogClient.createSession(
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
              session.getExternalSessionId(),
              restorePolicy
          )
      );
    } catch (RuntimeException exception) {
      binding.setLastError("AGENT_DIALOG_UNAVAILABLE:" + exception.getMessage());
      binding.setUpdatedAt(now);
      upsertSandboxBinding(binding);
      return toProjectSessionView(project, session, binding, command.browserClientId(), replacedPrevious);
    }
    session = session.ready(agentDialogSession.agentDialogSessionId(), agentDialogSession.externalSessionId(), now);
    upsertAgentSession(session);
    binding.setSandboxStatus("ready");
    binding.setLastError(null);
    binding.setUpdatedAt(now);
    upsertSandboxBinding(binding);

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
  public synchronized Map<String, Object> receiveAgentDialogEvents(
      String authorization,
      AgentDialogEventBatchRequest request
  ) {
    if (request == null || request.source() == null || request.source().projectId() == null) {
      throw new IllegalArgumentException("INVALID_AGENT_DIALOG_EVENT_BATCH");
    }
    requireProject(request.source().projectId());
    List<Map<String, String>> results = (request.events() == null ? List.<AgentDialogEventBatchRequest.Event>of() : request.events())
        .stream()
        .map(event -> storeAgentDialogEvent(request.source().projectId(), event))
        .toList();
    boolean accepted = results.stream().noneMatch(result -> "failed".equals(result.get("status")));
    return Map.of("accepted", accepted, "results", results);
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

  private GitRemoteConfigView toGitRemoteConfigView(Project project) {
    GitCredential credential = findGitCredential(project.getGitCredentialRef()).orElse(null);
    return new GitRemoteConfigView(
        project.getGitRemoteUrl(),
        defaultString(project.getGitRemoteName(), "origin"),
        defaultString(project.getGitCredentialType(), "none"),
        project.getGitCredentialRef() != null && !project.getGitCredentialRef().isBlank(),
        credential == null ? null : maskUsername(credential.getUsername()),
        credential == null ? null : credential.getSecretHint(),
        project.getGitRemoteConfiguredAt()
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
            binding.getPersistentStorageKind(),
            binding.getPersistentStorageKey(),
            binding.getAgentDialogBaseUrl(),
            binding.getExpiresAt()
        ),
        DEFAULT_RUNTIME_DEFAULTS,
        DEFAULT_CAPABILITIES,
        new ProjectSessionView.RuntimeAccessView("none"),
        new ProjectSessionView.BrowserLeaseView(browserClientId, replacedPrevious)
    );
  }

  private ProjectRuntimeView toProjectRuntimeView(Project project, SandboxBinding binding) {
    return new ProjectRuntimeView(
        new ProjectRuntimeView.ProjectView(
            project.getProjectId(),
            project.getName(),
            project.getProvider(),
            project.getRunnerMode(),
            project.getStatus()
        ),
        new ProjectRuntimeView.SandboxView(
            binding.getOpensandboxId(),
            binding.getSandboxStatus(),
            binding.getWorkspacePath(),
            binding.getPersistentStorageKind(),
            binding.getPersistentStorageKey(),
            binding.getAgentDialogBaseUrl(),
            binding.getExpiresAt()
        ),
        new ProjectRuntimeView.RuntimeAccessView("none"),
        new ProjectRuntimeView.RestoreConfigSyncView("synced", 0)
    );
  }

  private SandboxBinding ensureSandboxRuntime(
      Project project,
      String bindingOwnerId,
      String workspacePath,
      Instant now
  ) {
    SandboxBinding binding = findSandboxBindingByProjectId(project.getProjectId()).orElse(null);
    if (binding != null && binding.getOpensandboxId() != null && !binding.getOpensandboxId().isBlank()) {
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
        if (isTerminalSandboxStatus(inspectedStatus)) {
          // 终态 sandbox 已不可复用；保留项目和 workspace 绑定，清空 runtime id 后走重建流程。
          binding.setOpensandboxId(null);
          binding.setSandboxStatus("creating");
          binding.setLastError("SANDBOX_RECREATE_REQUIRED:" + inspectedStatus);
        }
        binding.setUpdatedAt(now);
        upsertSandboxBinding(binding);
      } catch (RuntimeException exception) {
        // OpenSandbox instances can expire or be deleted independently from the
        // control-plane database row. Clear the stale runtime id so this request
        // can recreate the sandbox against the existing project/PVC binding.
        binding.setOpensandboxId(null);
        binding.setSandboxStatus("creating");
        binding.setLastError("SANDBOX_INSPECT_FAILED:" + exception.getMessage());
        binding.setUpdatedAt(now);
        upsertSandboxBinding(binding);
      }
    }
    if (binding == null || binding.getOpensandboxId() == null || binding.getOpensandboxId().isBlank()) {
      if (provisionWorkspaceBeforeSession) {
        workspaceProvisioner.ensureWorkspaceReady(workspacePath, resolveStateRoot(project, workspacePath));
      }
      SandboxInstance sandbox = sandboxGateway.create(new CreateSandboxRequest(
          project.getProjectId(),
          project.getProvider(),
          project.getRunnerMode(),
          workspacePath
      ));
      if (binding == null) {
        binding = new SandboxBinding(
            Ids.newId("sbb"),
            project.getProjectId(),
            bindingOwnerId,
            sandbox.sandboxId(),
            sandbox.agentDialogBaseUrl(),
            sandbox.workspacePath(),
            sandbox.persistentStorage() == null ? null : sandbox.persistentStorage().kind(),
            sandbox.persistentStorage() == null ? null : sandbox.persistentStorage().key(),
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
        binding.setAgentSessionId(bindingOwnerId);
        binding.setOpensandboxId(sandbox.sandboxId());
        binding.setAgentDialogBaseUrl(sandbox.agentDialogBaseUrl());
        binding.setWorkspacePath(sandbox.workspacePath());
        binding.setPersistentStorageKind(sandbox.persistentStorage() == null ? null : sandbox.persistentStorage().kind());
        binding.setPersistentStorageKey(sandbox.persistentStorage() == null ? null : sandbox.persistentStorage().key());
        binding.setSandboxStatus(sandbox.status());
        binding.setExpiresAt(sandbox.expiresAt());
        binding.setLastError(null);
        if (binding.getCreatedAt() == null) {
          binding.setCreatedAt(now);
        }
        binding.setUpdatedAt(now);
      }
      upsertSandboxBinding(binding);
    }
    return binding;
  }

  private static boolean isTerminalSandboxStatus(String status) {
    if (status == null) {
      return false;
    }
    return switch (status) {
      case "deleted", "failed", "error" -> true;
      default -> false;
    };
  }

  private Map<String, String> storeAgentDialogEvent(String projectId, AgentDialogEventBatchRequest.Event event) {
    if (event == null || event.eventType() == null) {
      return Map.of("eventId", "unknown", "status", "ignored");
    }
    if ("runtime_config_deleted".equals(event.eventType())) {
      return deleteRuntimeConfig(projectId, event);
    }
    if (!"runtime_config_changed".equals(event.eventType())) {
      return Map.of("eventId", defaultString(event.eventId(), "unknown"), "status", "ignored");
    }
    Map<String, Object> payload = event.payload();
    if (payload == null) {
      return Map.of("eventId", defaultString(event.eventId(), "unknown"), "status", "failed");
    }
    String configType = String.valueOf(payload.get("configType"));
    Object configData = payload.get("configData");
    String configKey = configKeyFrom(configData);
    String restorePolicy = String.valueOf(payload.getOrDefault("restorePolicy", "sandbox_local"));
    Instant now = clock.instant();
    SandboxRuntimeConfig current = findSandboxRuntimeConfig(projectId, configType, configKey).orElse(null);
    SandboxRuntimeConfig config = new SandboxRuntimeConfig(
        current == null ? Ids.newId("cfg") : current.getConfigId(),
        projectId,
        configType,
        toJson(configData),
        restorePolicy,
        "agent_dialog",
        "active",
        current == null ? now : current.getCreatedAt(),
        now
    );
    upsertSandboxRuntimeConfig(config);
    return Map.of("eventId", defaultString(event.eventId(), "unknown"), "status", "stored");
  }

  private Map<String, String> deleteRuntimeConfig(String projectId, AgentDialogEventBatchRequest.Event event) {
    Map<String, Object> payload = event.payload();
    String configType = payload == null ? null : String.valueOf(payload.get("configType"));
    String configKey = payload == null ? null : String.valueOf(payload.get("configKey"));
    if (configKey == null || configKey.isBlank()) {
      configKey = configKeyFrom(payload == null ? null : payload.get("configData"));
    }
    Optional<SandboxRuntimeConfig> current = findSandboxRuntimeConfig(projectId, configType, configKey);
    if (current.isEmpty()) {
      return Map.of("eventId", defaultString(event.eventId(), "unknown"), "status", "ignored");
    }
    SandboxRuntimeConfig config = current.get();
    config.setStatus("deleted");
    config.setUpdatedAt(clock.instant());
    upsertSandboxRuntimeConfig(config);
    return Map.of("eventId", defaultString(event.eventId(), "unknown"), "status", "deleted");
  }

  private Optional<AgentSession> findAgentSessionByProjectId(String projectId) {
    AgentSession session = agentSessionMapper.selectOne(
        new LambdaQueryWrapper<AgentSession>().eq(AgentSession::getProjectId, projectId)
    );
    return Optional.ofNullable(session);
  }

  private void cleanupSandboxRuntime(SandboxBinding binding, Instant now) {
    String sandboxId = binding.getOpensandboxId();
    if (sandboxId == null || sandboxId.isBlank()) {
      return;
    }
    try {
      sandboxGateway.delete(sandboxId);
    } catch (RuntimeException exception) {
      if (!isMissingRuntimeError(exception)) {
        binding.setLastError("SANDBOX_DELETE_FAILED:" + exception.getMessage());
        binding.setUpdatedAt(now);
        upsertSandboxBinding(binding);
        throw new BizException(
            "PROJECT_RUNTIME_CLEANUP_FAILED",
            "PROJECT_RUNTIME_CLEANUP_FAILED:" + binding.getProjectId(),
            400
        );
      }
    }
  }

  private void cleanupPersistentStorage(SandboxBinding binding, Instant now) {
    String kind = binding.getPersistentStorageKind();
    String key = binding.getPersistentStorageKey();
    if (kind == null || kind.isBlank() || key == null || key.isBlank()) {
      return;
    }
    if ("local_path".equals(kind)) {
      validateLocalPathCleanupTarget(binding, key, now);
    }
    try {
      sandboxGateway.deletePersistentStorage(new SandboxPersistentStorage(kind, key));
    } catch (UnsupportedOperationException exception) {
      binding.setLastError("PERSISTENT_STORAGE_CLEANUP_UNSUPPORTED:" + kind);
      binding.setUpdatedAt(now);
      upsertSandboxBinding(binding);
      throw new BizException(
          "PROJECT_STORAGE_CLEANUP_UNSUPPORTED",
          "PROJECT_STORAGE_CLEANUP_UNSUPPORTED:" + kind,
          400
      );
    } catch (RuntimeException exception) {
      binding.setLastError("PERSISTENT_STORAGE_CLEANUP_FAILED:" + exception.getMessage());
      binding.setUpdatedAt(now);
      upsertSandboxBinding(binding);
      throw new BizException(
          "PROJECT_STORAGE_CLEANUP_FAILED",
          "PROJECT_STORAGE_CLEANUP_FAILED:" + binding.getProjectId(),
          400
      );
    }
  }

  private void validateLocalPathCleanupTarget(SandboxBinding binding, String key, Instant now) {
    Path storagePath = Path.of(key).normalize();
    if (binding.getWorkspacePath() != null && !binding.getWorkspacePath().isBlank()
        && !Path.of(binding.getWorkspacePath()).normalize().equals(storagePath)) {
      failStorageCleanup(binding, now, "PERSISTENT_STORAGE_KEY_MISMATCH");
    }
    Path workspaceRoot = Path.of(defaultWorkspaceRoot).normalize();
    if (!storagePath.isAbsolute()
        || !workspaceRoot.isAbsolute()
        || storagePath.equals(workspaceRoot)
        || !storagePath.startsWith(workspaceRoot)) {
      failStorageCleanup(binding, now, "PERSISTENT_STORAGE_PATH_OUTSIDE_ROOT");
    }
  }

  private void failStorageCleanup(SandboxBinding binding, Instant now, String lastError) {
    binding.setLastError(lastError);
    binding.setUpdatedAt(now);
    upsertSandboxBinding(binding);
    throw new BizException(
        "PROJECT_STORAGE_CLEANUP_FAILED",
        "PROJECT_STORAGE_CLEANUP_FAILED:" + binding.getProjectId(),
        400
    );
  }

  private void deleteProjectMetadata(String projectId) {
    if (sandboxRuntimeConfigMapper != null) {
      sandboxRuntimeConfigMapper.delete(
          new LambdaQueryWrapper<SandboxRuntimeConfig>().eq(SandboxRuntimeConfig::getProjectId, projectId)
      );
    }
    sandboxBindingMapper.delete(
        new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId)
    );
    agentSessionMapper.delete(
        new LambdaQueryWrapper<AgentSession>().eq(AgentSession::getProjectId, projectId)
    );
    projectMapper.deleteById(projectId);
  }

  private boolean isMissingRuntimeError(RuntimeException exception) {
    String message = exception.getMessage();
    if (message == null) {
      return false;
    }
    String normalized = message.toLowerCase();
    return normalized.contains("not found")
        || normalized.contains("404")
        || normalized.contains("deleted")
        || normalized.contains("terminated");
  }

  private Optional<SandboxBinding> findSandboxBindingByProjectId(String projectId) {
    SandboxBinding binding = sandboxBindingMapper.selectOne(
        new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId)
    );
    return Optional.ofNullable(binding);
  }

  private Optional<GitCredential> findGitCredential(String credentialRef) {
    if (credentialRef == null || credentialRef.isBlank() || gitCredentialMapper == null) {
      return Optional.empty();
    }
    return Optional.ofNullable(gitCredentialMapper.selectById(credentialRef));
  }

  private Optional<SandboxRuntimeConfig> findSandboxRuntimeConfig(String projectId, String configType, String configKey) {
    if (sandboxRuntimeConfigMapper == null || projectId == null || configType == null || configKey == null) {
      return Optional.empty();
    }
    return sandboxRuntimeConfigMapper
        .selectList(new LambdaQueryWrapper<SandboxRuntimeConfig>()
            .eq(SandboxRuntimeConfig::getProjectId, projectId)
            .eq(SandboxRuntimeConfig::getConfigType, configType)
            .ne(SandboxRuntimeConfig::getStatus, "deleted"))
        .stream()
        .filter(config -> configKey.equals(configKeyFrom(config.getConfigData())))
        .findFirst();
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
      return;
    }
    if (binding.getLastError() == null) {
      sandboxBindingMapper.update(
          null,
          new LambdaUpdateWrapper<SandboxBinding>()
              .eq(SandboxBinding::getBindingId, binding.getBindingId())
              .set(SandboxBinding::getLastError, null)
      );
    }
  }

  private void upsertSandboxRuntimeConfig(SandboxRuntimeConfig config) {
    if (sandboxRuntimeConfigMapper == null) {
      throw new IllegalStateException("SANDBOX_RUNTIME_CONFIG_MAPPER_UNAVAILABLE");
    }
    if (sandboxRuntimeConfigMapper.updateById(config) == 0) {
      sandboxRuntimeConfigMapper.insert(config);
    }
  }

  private void ensureCredentialServices() {
    if (gitCredentialMapper == null || secretCipher == null) {
      throw new IllegalStateException("GIT_CREDENTIAL_SERVICE_UNAVAILABLE");
    }
  }

  private String toSecretHint(String secret) {
    if (secret == null || secret.isBlank()) {
      return null;
    }
    int suffixLength = Math.min(4, secret.length());
    return "****" + secret.substring(secret.length() - suffixLength);
  }

  private String maskUsername(String username) {
    if (username == null || username.isBlank()) {
      return null;
    }
    String trimmed = username.trim();
    if (trimmed.length() <= 2) {
      return trimmed.charAt(0) + "*";
    }
    return trimmed.charAt(0) + "***" + trimmed.charAt(trimmed.length() - 1);
  }

  private String defaultString(String value, String fallback) {
    return value == null || value.isBlank() ? fallback : value.trim();
  }

  private String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private String toJson(Object value) {
    try {
      return OBJECT_MAPPER.writeValueAsString(value);
    } catch (JsonProcessingException error) {
      throw new IllegalArgumentException("INVALID_CONFIG_DATA", error);
    }
  }

  @SuppressWarnings("unchecked")
  private String configKeyFrom(Object value) {
    if (value instanceof String json) {
      try {
        return configKeyFrom(OBJECT_MAPPER.readValue(json, Map.class));
      } catch (JsonProcessingException error) {
        return null;
      }
    }
    if (!(value instanceof Map<?, ?> map)) {
      return null;
    }
    Object configKey = map.get("configKey");
    return configKey instanceof String key && !key.isBlank() ? key : null;
  }

  private String resolveWorkspacePath(Project project, String requestedWorkspacePath) {
    if (requestedWorkspacePath != null && !requestedWorkspacePath.isBlank()) {
      return requestedWorkspacePath;
    }
    if (singleWorkspaceRoot) {
      return defaultWorkspaceRoot;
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

  private String runtimeBindingOwnerId(Project project) {
    return "runtime_" + fallbackKeyFromProjectId(project.getProjectId());
  }
}
