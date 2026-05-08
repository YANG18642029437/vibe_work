package com.vibework.controlplane.controller;

import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vibework.controlplane.session.client.AgentDialogClient;
import com.vibework.controlplane.session.client.AgentDialogSessionResult;
import org.junit.jupiter.api.Test;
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
    "vibe-work.agent-dialog.base-url=http://127.0.0.1:8787"
})
class ProjectControllerTest {

  @Autowired
  private MockMvc mockMvc;

  @Test
  void createsProjectAndStartsFakeSession() throws Exception {
    String projectJson = mockMvc.perform(post("/projects")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"name\":\"Todo App\",\"description\":\"demo\",\"provider\":\"codex\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.projectId", startsWith("project_")))
        .andExpect(jsonPath("$.runnerMode").value("codex_app_server"))
        .andExpect(jsonPath("$.sandboxStatus").value("not_started"))
        .andReturn()
        .getResponse()
        .getContentAsString();

    String projectId = projectJson.replaceAll(".*\"projectId\":\"([^\"]+)\".*", "$1");

    mockMvc.perform(get("/projects"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].projectId").value(projectId))
        .andExpect(jsonPath("$.items[0].sandboxStatus").value("not_started"));

    mockMvc.perform(post("/projects/" + projectId + "/session")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"browserClientId\":\"browser_demo\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.session.agentDialogSessionId").value("adlg_test"))
        .andExpect(jsonPath("$.sandbox.sandboxStatus").value("ready"))
        .andExpect(jsonPath("$.sandbox.agentDialogPublicBaseUrl").value("http://127.0.0.1:8787"))
        .andExpect(jsonPath("$.runtimeDefaults.model").value("default"))
        .andExpect(jsonPath("$.runtimeDefaults.permissionMode").value("acceptEdits"))
        .andExpect(jsonPath("$.runtimeDefaults.thinkingEnabled").value(true))
        .andExpect(jsonPath("$.capabilities.supportsInterrupt").value(true))
        .andExpect(jsonPath("$.capabilities.supportsApproval").value(true))
        .andExpect(jsonPath("$.capabilities.supportsReasoning").value(true))
        .andExpect(jsonPath("$.capabilities.supportsAttachments").value(true))
        .andExpect(jsonPath("$.capabilities.supportsSlashTools").value(true))
        .andExpect(jsonPath("$.runtimeAccess.authMode").value("none"))
        .andExpect(jsonPath("$.browserLease.browserClientId").value("browser_demo"));
  }

  @TestConfiguration
  static class StubAgentDialogClientConfig {
    @Bean
    @Primary
    AgentDialogClient stubAgentDialogClient() {
      return input -> new AgentDialogSessionResult("adlg_test", null);
    }
  }
}
