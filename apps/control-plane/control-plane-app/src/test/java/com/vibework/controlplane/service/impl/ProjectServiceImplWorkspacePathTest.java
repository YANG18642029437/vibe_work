package com.vibework.controlplane.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.vibework.controlplane.domain.entity.Project;
import com.vibework.controlplane.domain.enums.Provider;
import java.time.Clock;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class ProjectServiceImplWorkspacePathTest {

  @Test
  void resolvesSandboxWorkspaceRootDirectlyWhenSingleWorkspaceIsEnabled() {
    ProjectServiceImpl service = newService("/workspace", "/workspace/.agent-state", true);
    Project project = project("project_demo", "ws_demo");

    String workspacePath = ReflectionTestUtils.invokeMethod(service, "resolveWorkspacePath", project, null);
    String stateRoot = ReflectionTestUtils.invokeMethod(service, "resolveStateRoot", project, workspacePath);

    assertEquals("/workspace", workspacePath);
    assertEquals("/workspace/.agent-state", stateRoot);
  }

  @Test
  void keepsWorkspaceKeyIsolationForFakeLocalWorkspaces() {
    ProjectServiceImpl service = newService("/tmp/vibe-work-web-projects", "/tmp/vibe-work-web-projects/.agent-state", false);
    Project project = project("project_demo", "ws_demo");

    String workspacePath = ReflectionTestUtils.invokeMethod(service, "resolveWorkspacePath", project, null);

    assertEquals("/tmp/vibe-work-web-projects/ws_demo", workspacePath);
  }

  @Test
  void honorsExplicitWorkspacePathOverrides() {
    ProjectServiceImpl service = newService("/workspace", "/workspace/.agent-state", true);
    Project project = project("project_demo", "ws_demo");

    String workspacePath = ReflectionTestUtils.invokeMethod(service, "resolveWorkspacePath", project, "/custom/workspace");

    assertEquals("/custom/workspace", workspacePath);
  }

  private ProjectServiceImpl newService(String workspaceRoot, String stateRoot, boolean singleWorkspaceRoot) {
    return new ProjectServiceImpl(
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        Clock.systemUTC(),
        workspaceRoot,
        stateRoot,
        0,
        null,
        false,
        singleWorkspaceRoot
    );
  }

  private Project project(String projectId, String workspaceKey) {
    Instant now = Instant.parse("2026-05-17T00:00:00Z");
    return new Project(
        projectId,
        "Demo",
        "demo",
        Provider.CODEX,
        "codex_app_server",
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
  }
}
