package com.vibework.controlplane.controller;

import com.vibework.controlplane.common.Provider;
import com.vibework.controlplane.session.application.AgentSessionService;
import com.vibework.controlplane.session.application.command.CreateProjectCommand;
import com.vibework.controlplane.session.application.command.CreateProjectSessionCommand;
import com.vibework.controlplane.session.application.dto.ProjectCardView;
import com.vibework.controlplane.session.application.dto.ProjectListView;
import com.vibework.controlplane.session.application.dto.ProjectSessionView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ProjectController {
  private final AgentSessionService agentSessionService;

  ProjectController(AgentSessionService agentSessionService) {
    this.agentSessionService = agentSessionService;
  }

  @PostMapping("/projects")
  ProjectCardView createProject(@RequestBody CreateProjectRequest request) {
    return agentSessionService.createProject(
        new CreateProjectCommand(request.name(), request.description(), Provider.fromWireValue(request.provider()))
    );
  }

  @GetMapping("/projects")
  ProjectListView listProjects() {
    return agentSessionService.listProjects();
  }

  @GetMapping("/projects/{projectId}")
  ProjectCardView getProject(@PathVariable String projectId) {
    return agentSessionService.getProject(projectId);
  }

  @PostMapping("/projects/{projectId}/session")
  ProjectSessionView createSession(@PathVariable String projectId, @RequestBody CreateProjectSessionRequest request) {
    return agentSessionService.createOrGetProjectSession(
        projectId,
        new CreateProjectSessionCommand(request.browserClientId(), request.workspacePath())
    );
  }

  @GetMapping("/projects/{projectId}/session")
  ProjectSessionView getSession(@PathVariable String projectId) {
    return agentSessionService.getProjectSession(projectId);
  }

  @GetMapping("/projects/{projectId}/files")
  Object listFiles(@PathVariable String projectId) {
    return agentSessionService.listFiles(projectId);
  }

  @GetMapping("/projects/{projectId}/files/read")
  Object readFile(@PathVariable String projectId, @RequestParam String path) {
    return agentSessionService.readFile(projectId, path);
  }

  record CreateProjectRequest(String name, String description, String provider) {}

  record CreateProjectSessionRequest(String browserClientId, String workspacePath) {}
}
