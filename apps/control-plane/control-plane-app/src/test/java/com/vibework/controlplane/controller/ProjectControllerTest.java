package com.vibework.controlplane.controller;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.common.response.ResultData;
import com.vibework.controlplane.agentdialog.AgentDialogClient;
import com.vibework.controlplane.domain.dto.AgentDialogSessionResult;
import com.vibework.controlplane.domain.dto.CreateAgentDialogSessionRequest;
import com.vibework.controlplane.domain.entity.AgentSession;
import com.vibework.controlplane.domain.entity.Project;
import com.vibework.controlplane.domain.entity.SandboxRuntimeConfig;
import com.vibework.controlplane.domain.entity.SandboxBinding;
import com.vibework.controlplane.mapper.AgentSessionMapper;
import com.vibework.controlplane.mapper.ProjectMapper;
import com.vibework.controlplane.mapper.SandboxBindingMapper;
import com.vibework.controlplane.mapper.SandboxRuntimeConfigMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
    "vibe-work.fake-sandbox=true",
    "vibe-work.sandbox.fake.agent-dialog-base-url=http://127.0.0.1:8787",
    "vibe-work.sandbox.fake.preview-port=4173",
    "spring.datasource.url=jdbc:h2:mem:control-plane-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=true",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.flyway.enabled=false",
    "spring.sql.init.mode=always"
})
class ProjectControllerTest {
  @TempDir
  Path tempDir;

  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private SandboxBindingMapper sandboxBindingMapper;

  @Autowired
  private SandboxRuntimeConfigMapper sandboxRuntimeConfigMapper;

  @Autowired
  private AgentSessionMapper agentSessionMapper;

  @Autowired
  private ProjectMapper projectMapper;

  @Autowired
  private RecordingAgentDialogClient agentDialogClient;

  @Test
  void createsProjectAndStartsFakeSession() throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Todo App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andExpect(header().exists("X-Request-Id"))
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS))
        .andExpect(jsonPath("$.message").value("success"))
        .andExpect(jsonPath("$.data.projectId", startsWith("project_")))
        .andExpect(jsonPath("$.data.runnerMode").value("codex_app_server"))
        .andExpect(jsonPath("$.data.sandboxStatus").value("not_started"))
        .andReturn()
        .getResponse()
        .getContentAsString();

    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(get("/projects"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS))
        .andExpect(jsonPath("$.data.items[0].projectId").value(projectId))
        .andExpect(jsonPath("$.data.items[0].sandboxStatus").value("not_started"));

    mockMvc.perform(get("/projects/" + projectId + "/preview"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS))
        .andExpect(jsonPath("$.data.projectId").value(projectId))
        .andExpect(jsonPath("$.data.status").value("not_configured"))
        .andExpect(jsonPath("$.data.port").value(4173))
        .andExpect(jsonPath("$.data.url").doesNotExist());

    String sessionJson = mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_demo\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS))
        .andExpect(jsonPath("$.data.session.agentDialogSessionId").value("adlg_test"))
        .andExpect(jsonPath("$.data.sandbox.sandboxStatus").value("ready"))
        .andExpect(jsonPath("$.data.sandbox.agentDialogPublicBaseUrl").value("http://127.0.0.1:8787"))
        .andExpect(jsonPath("$.data.sandbox.persistentStorageKind").value("local_path"))
        .andExpect(jsonPath("$.data.runtimeDefaults.model").value("gpt-5.5"))
        .andExpect(jsonPath("$.data.runtimeDefaults.permissionMode").value("acceptEdits"))
        .andExpect(jsonPath("$.data.runtimeDefaults.thinkingEnabled").value(true))
        .andExpect(jsonPath("$.data.capabilities.supportsInterrupt").value(true))
        .andExpect(jsonPath("$.data.capabilities.supportsApproval").value(true))
        .andExpect(jsonPath("$.data.capabilities.supportsReasoning").value(true))
        .andExpect(jsonPath("$.data.capabilities.supportsAttachments").value(true))
        .andExpect(jsonPath("$.data.capabilities.supportsSlashTools").value(true))
        .andExpect(jsonPath("$.data.runtimeAccess.authMode").value("none"))
        .andExpect(jsonPath("$.data.browserLease.browserClientId").value("browser_demo"))
        .andReturn()
        .getResponse()
        .getContentAsString();

    String workspacePath = sessionJson.replaceAll(".*\"workspacePath\":\"([^\"]+)\".*", "$1");
    assertTrue(Files.exists(Path.of(workspacePath)));
    assertTrue(Files.exists(Path.of(workspacePath, "README.md")));
    mockMvc.perform(get("/projects/" + projectId + "/session"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.sandbox.persistentStorageKey").value(workspacePath));

    mockMvc.perform(get("/projects/" + projectId + "/preview"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS))
        .andExpect(jsonPath("$.data.projectId").value(projectId))
        .andExpect(jsonPath("$.data.status").value("ready"))
        .andExpect(jsonPath("$.data.port").value(4173))
        .andExpect(jsonPath("$.data.url").value("http://127.0.0.1:4173"))
        .andExpect(jsonPath("$.data.source").value("configured"));
  }

  @Test
  void returnsUnifiedFailurePayloadWhenProjectNotFound() throws Exception {
    mockMvc.perform(get("/projects/project_not_found"))
        .andExpect(status().isNotFound())
        .andExpect(header().exists("X-Request-Id"))
        .andExpect(jsonPath("$.code").value(ResultData.FAIL))
        .andExpect(jsonPath("$.message").value("PROJECT_NOT_FOUND:project_not_found"))
        .andExpect(jsonPath("$.data").isEmpty())
        .andExpect(jsonPath("$.expandData.errorCode").value("PROJECT_NOT_FOUND"))
        .andExpect(jsonPath("$.expandData.requestId").isNotEmpty());
  }

  @Test
  void returnsUnifiedFailurePayloadWhenDeletingMissingProject() throws Exception {
    mockMvc.perform(delete("/projects/project_missing_delete"))
        .andExpect(status().isNotFound())
        .andExpect(header().exists("X-Request-Id"))
        .andExpect(jsonPath("$.code").value(ResultData.FAIL))
        .andExpect(jsonPath("$.message").value("PROJECT_NOT_FOUND:project_missing_delete"))
        .andExpect(jsonPath("$.expandData.errorCode").value("PROJECT_NOT_FOUND"));
  }

  @Test
  void storesGitRemoteConfigWithoutReturningSecret() throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Repo App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(patch("/projects/" + projectId + "/git/remote")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "remoteUrl":"https://github.com/example/repo.git",
                  "remoteName":"origin",
                  "credentialType":"pat",
                  "username":"octocat",
                  "credentialSecret":"ghp_secret_value"
                }
                """))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.remoteUrl").value("https://github.com/example/repo.git"))
        .andExpect(jsonPath("$.data.remoteName").value("origin"))
        .andExpect(jsonPath("$.data.credentialType").value("pat"))
        .andExpect(jsonPath("$.data.credentialConfigured").value(true))
        .andExpect(jsonPath("$.data.usernameHint").value("o***t"))
        .andExpect(jsonPath("$.data.secretHint").value("****alue"))
        .andExpect(content().string(not(containsString("ghp_secret_value"))));

    mockMvc.perform(get("/projects/" + projectId + "/git/remote"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.remoteUrl").value("https://github.com/example/repo.git"))
        .andExpect(jsonPath("$.data.credentialConfigured").value(true))
        .andExpect(content().string(not(containsString("ghp_secret_value"))));
  }

  @Test
  void createsProjectRuntimeWithoutPersistingControlPlaneSessionFact() throws Exception {
    agentDialogClient.clear();
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Runtime App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(post("/projects/" + projectId + "/runtime")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_runtime\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.project.projectId").value(projectId))
        .andExpect(jsonPath("$.data.sandbox.sandboxStatus").value("ready"))
        .andExpect(jsonPath("$.data.sandbox.agentDialogPublicBaseUrl").value("http://127.0.0.1:8787"))
        .andExpect(jsonPath("$.data.runtimeAccess.authMode").value("none"))
        .andExpect(jsonPath("$.data.restoreConfigSync.status").value("synced"))
        .andExpect(jsonPath("$.data.session").doesNotExist());

    assertTrue(agentDialogClient.requests().isEmpty());
    Long sessionCount = agentSessionMapper.selectCount(
        new LambdaQueryWrapper<AgentSession>().eq(AgentSession::getProjectId, projectId)
    );
    assertEquals(0L, sessionCount);
  }

  @Test
  void recreatesRuntimeWhenPersistedSandboxIdNoLongerExists() throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Stale Runtime App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(post("/projects/" + projectId + "/runtime")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_runtime\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.sandbox.sandboxStatus").value("ready"));

    SandboxBinding binding = sandboxBindingMapper
        .selectOne(new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId));
    binding.setOpensandboxId("fake-sandbox-stale-runtime");
    binding.setSandboxStatus("ready");
    binding.setLastError(null);
    sandboxBindingMapper.updateById(binding);

    mockMvc.perform(post("/projects/" + projectId + "/runtime")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_runtime\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.sandbox.sandboxStatus").value("ready"))
        .andExpect(jsonPath("$.data.sandbox.opensandboxId").value("fake-sandbox-" + projectId))
        .andExpect(jsonPath("$.data.sandbox.agentDialogPublicBaseUrl").value("http://127.0.0.1:8787"));

    mockMvc.perform(get("/projects/" + projectId + "/preview"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.status").value("ready"))
        .andExpect(jsonPath("$.data.url").value("http://127.0.0.1:4173"));

    mockMvc.perform(get("/projects/" + projectId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.sandboxStatus").value("ready"))
        .andExpect(jsonPath("$.data.lastError").doesNotExist());
  }

  @Test
  void storesRuntimeConfigChangedEvent() throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Runtime Config App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(post("/internal/agent-dialog/events")
            .header("Authorization", "Bearer test-callback-token")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "schemaVersion":1,
                  "source":{
                    "projectId":"%s",
                    "sandboxId":"sbox_test",
                    "agentDialogInstanceId":"adlg_runtime_test"
                  },
                  "events":[{
                    "eventId":"evt_git_remote",
                    "eventType":"runtime_config_changed",
                    "occurredAt":"2026-05-14T10:00:00Z",
                    "payload":{
                      "configType":"git.remote",
                      "configData":{
                        "configKey":"origin",
                        "remoteName":"origin",
                        "remoteUrl":"https://github.com/example/repo.git"
                      },
                      "restorePolicy":"sandbox_local"
                    }
                  }]
                }
                """.formatted(projectId)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.accepted").value(true))
        .andExpect(jsonPath("$.data.results[0].eventId").value("evt_git_remote"))
        .andExpect(jsonPath("$.data.results[0].status").value("stored"));

    SandboxRuntimeConfig config = sandboxRuntimeConfigMapper.selectOne(
        new LambdaQueryWrapper<SandboxRuntimeConfig>().eq(SandboxRuntimeConfig::getProjectId, projectId)
    );
    assertEquals("git.remote", config.getConfigType());
    assertTrue(config.getConfigData().contains("configKey"));
    assertTrue(config.getConfigData().contains("origin"));
    assertTrue(config.getConfigData().contains("https://github.com/example/repo.git"));
  }

  @Test
  void restoresAgentDialogSessionWhenSandboxIsRecreated() throws Exception {
    agentDialogClient.clear();
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Restore Session\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_restore\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.session.agentDialogSessionId").value("adlg_test"));

    SandboxBinding binding = sandboxBindingMapper
        .selectOne(new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId));
    binding.setSandboxStatus("deleted");
    sandboxBindingMapper.updateById(binding);

    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_restore\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.session.agentDialogSessionId").value("adlg_test"));

    CreateAgentDialogSessionRequest recreatedRequest = agentDialogClient.requests().get(1);
    assertEquals("adlg_test", recreatedRequest.requestedSessionId());
    assertEquals("external_test", recreatedRequest.externalSessionId());
    assertEquals("restore_or_create", recreatedRequest.restorePolicy());
  }

  @Test
  void deletesProjectAndFakeWorkspaceDirectory() throws Exception {
    String projectId = createProject("Delete Workspace App");
    String sessionJson = mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_delete\"}"))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    String workspacePath = sessionJson.replaceAll(".*\"workspacePath\":\"([^\"]+)\".*", "$1");
    Path workspace = Path.of(workspacePath);
    assertTrue(Files.exists(workspace));

    mockMvc.perform(delete("/projects/" + projectId))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.code").value(ResultData.SUCCESS));

    assertFalse(Files.exists(workspace));
  }

  @Test
  void deletesProjectMetadataAfterCleanupSucceeds() throws Exception {
    String projectId = createProject("Delete Metadata App");
    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_delete_metadata\"}"))
        .andExpect(status().isOk());
    mockMvc.perform(post("/internal/agent-dialog/events")
            .header("Authorization", "Bearer test-callback-token")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "schemaVersion":1,
                  "source":{
                    "projectId":"%s",
                    "sandboxId":"sbox_test",
                    "agentDialogInstanceId":"adlg_runtime_delete"
                  },
                  "events":[{
                    "eventId":"evt_runtime_config_delete",
                    "eventType":"runtime_config_changed",
                    "occurredAt":"2026-05-14T10:00:00Z",
                    "payload":{
                      "configType":"git.remote",
                      "configData":{
                        "configKey":"origin",
                        "remoteName":"origin",
                        "remoteUrl":"https://github.com/example/repo.git"
                      },
                      "restorePolicy":"sandbox_local"
                    }
                  }]
                }
                """.formatted(projectId)))
        .andExpect(status().isOk());

    mockMvc.perform(delete("/projects/" + projectId))
        .andExpect(status().isOk());

    assertEquals(0L, projectMapper.selectCount(
        new LambdaQueryWrapper<Project>().eq(Project::getProjectId, projectId)
    ));
    assertEquals(0L, agentSessionMapper.selectCount(
        new LambdaQueryWrapper<AgentSession>().eq(AgentSession::getProjectId, projectId)
    ));
    assertEquals(0L, sandboxBindingMapper.selectCount(
        new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId)
    ));
    assertEquals(0L, sandboxRuntimeConfigMapper.selectCount(
        new LambdaQueryWrapper<SandboxRuntimeConfig>().eq(SandboxRuntimeConfig::getProjectId, projectId)
    ));
  }

  @Test
  void keepsProjectMetadataWhenPvcCleanupIsUnsupported() throws Exception {
    String projectId = createProject("Delete Unsupported Storage App");
    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_delete_unsupported\"}"))
        .andExpect(status().isOk());

    SandboxBinding binding = sandboxBindingMapper
        .selectOne(new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId));
    binding.setPersistentStorageKind("pvc");
    binding.setPersistentStorageKey("vibe-work-project-test");
    sandboxBindingMapper.updateById(binding);

    mockMvc.perform(delete("/projects/" + projectId))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value(ResultData.FAIL))
        .andExpect(jsonPath("$.expandData.errorCode").value("PROJECT_STORAGE_CLEANUP_UNSUPPORTED"));

    assertEquals(1L, projectMapper.selectCount(
        new LambdaQueryWrapper<Project>().eq(Project::getProjectId, projectId)
    ));
    assertEquals(1L, sandboxBindingMapper.selectCount(
        new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId)
    ));
  }

  @Test
  void refusesToDeleteLocalPathOutsideWorkspaceRoot() throws Exception {
    String projectId = createProject("Delete Outside Workspace App");
    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_delete_outside_root\"}"))
        .andExpect(status().isOk());

    Path outsideWorkspace = tempDir.resolve("outside-workspace");
    Files.createDirectories(outsideWorkspace);
    Files.writeString(outsideWorkspace.resolve("README.md"), "do not delete");
    SandboxBinding binding = sandboxBindingMapper
        .selectOne(new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId));
    binding.setWorkspacePath(outsideWorkspace.toString());
    binding.setPersistentStorageKey(outsideWorkspace.toString());
    sandboxBindingMapper.updateById(binding);

    mockMvc.perform(delete("/projects/" + projectId))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value(ResultData.FAIL))
        .andExpect(jsonPath("$.expandData.errorCode").value("PROJECT_STORAGE_CLEANUP_FAILED"));

    assertTrue(Files.exists(outsideWorkspace));
    assertEquals(1L, projectMapper.selectCount(
        new LambdaQueryWrapper<Project>().eq(Project::getProjectId, projectId)
    ));
    SandboxBinding retainedBinding = sandboxBindingMapper
        .selectOne(new LambdaQueryWrapper<SandboxBinding>().eq(SandboxBinding::getProjectId, projectId));
    assertEquals("PERSISTENT_STORAGE_PATH_OUTSIDE_ROOT", retainedBinding.getLastError());
  }

  @TestConfiguration
  static class StubAgentDialogClientConfig {
    @Bean
    @Primary
    RecordingAgentDialogClient stubAgentDialogClient() {
      return new RecordingAgentDialogClient();
    }
  }

  static class RecordingAgentDialogClient implements AgentDialogClient {
    private final List<CreateAgentDialogSessionRequest> requests = new ArrayList<>();

    @Override
    public AgentDialogSessionResult createSession(CreateAgentDialogSessionRequest input) {
      requests.add(input);
      return new AgentDialogSessionResult("adlg_test", "external_test");
    }

    List<CreateAgentDialogSessionRequest> requests() {
      return requests;
    }

    void clear() {
      requests.clear();
    }
  }

  private String createProject(String name) throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"name":"%s","description":"demo","provider":"codex"}
                """.formatted(name)))
        .andExpect(status().isOk())
        .andReturn()
        .getResponse()
        .getContentAsString();
    return projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");
  }
}
