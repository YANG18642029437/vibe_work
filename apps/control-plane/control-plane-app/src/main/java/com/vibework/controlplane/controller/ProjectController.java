package com.vibework.controlplane.controller;

import com.vibework.controlplane.biz.ProjectBizService;
import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.common.response.ResultData;
import com.vibework.controlplane.domain.dto.AgentDialogEventBatchRequest;
import com.vibework.controlplane.domain.dto.CreateProjectRequest;
import com.vibework.controlplane.domain.dto.CreateProjectSessionRequest;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectRuntimeView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ProjectController {
  private final ProjectBizService projectBizService;

  ProjectController(ProjectBizService projectBizService) {
    this.projectBizService = projectBizService;
  }

  @PostMapping("/projects")
  ResultData<ProjectCardView> createProject(@RequestBody CreateProjectRequest request) {
    ProjectCardView result = projectBizService.createProject(
        request.name(),
        request.description(),
        Provider.fromWireValue(request.provider())
    );
    return ResultData.success(result);
  }

  @GetMapping("/projects")
  ResultData<ProjectListView> listProjects() {
    return ResultData.success(projectBizService.listProjects());
  }

  @GetMapping("/projects/{projectId}")
  ResultData<ProjectCardView> getProject(@PathVariable String projectId) {
    return ResultData.success(projectBizService.getProject(projectId));
  }

  @DeleteMapping("/projects/{projectId}")
  ResultData<Void> deleteProject(@PathVariable String projectId) {
    projectBizService.deleteProject(projectId);
    return ResultData.success();
  }

  @GetMapping("/projects/{projectId}/git/remote")
  ResultData<GitRemoteConfigView> getGitRemote(@PathVariable String projectId) {
    return ResultData.success(projectBizService.getGitRemoteConfig(projectId));
  }

  @PatchMapping("/projects/{projectId}/git/remote")
  ResultData<GitRemoteConfigView> updateGitRemote(
      @PathVariable String projectId,
      @RequestBody UpdateGitRemoteRequest request
  ) {
    return ResultData.success(projectBizService.updateGitRemoteConfig(projectId, request));
  }

  @PostMapping("/projects/{projectId}/runtime")
  ResultData<ProjectRuntimeView> createRuntime(
      @PathVariable String projectId,
      @RequestBody CreateProjectSessionRequest request
  ) {
    ProjectRuntimeView result = projectBizService.createOrGetRuntime(
        projectId,
        request.browserClientId(),
        request.workspacePath()
    );
    return ResultData.success(result);
  }

  @PostMapping("/projects/{projectId}/session")
  ResultData<ProjectSessionView> createSession(
      @PathVariable String projectId,
      @RequestBody CreateProjectSessionRequest request
  ) {
    ProjectSessionView result = projectBizService.createOrGetSession(
        projectId,
        request.browserClientId(),
        request.workspacePath()
    );
    return ResultData.success(result);
  }

  @GetMapping("/projects/{projectId}/session")
  ResultData<ProjectSessionView> getSession(@PathVariable String projectId) {
    return ResultData.success(projectBizService.getSession(projectId));
  }

  @GetMapping("/projects/{projectId}/preview")
  ResultData<ProjectPreviewView> getPreview(@PathVariable String projectId, @RequestParam(required = false) Integer port) {
    return ResultData.success(projectBizService.getPreview(projectId, port));
  }

  @PostMapping("/internal/agent-dialog/events")
  ResultData<Map<String, Object>> receiveAgentDialogEvents(
      @RequestHeader(value = "Authorization", required = false) String authorization,
      @RequestBody AgentDialogEventBatchRequest request
  ) {
    return ResultData.success(projectBizService.receiveAgentDialogEvents(authorization, request));
  }

  @GetMapping("/projects/{projectId}/files")
  @Deprecated(forRemoval = false)
  ResultData<Object> listFiles(@PathVariable String projectId) {
    return ResultData.success(projectBizService.listFiles(projectId));
  }

  @GetMapping("/projects/{projectId}/files/read")
  @Deprecated(forRemoval = false)
  ResultData<Object> readFile(@PathVariable String projectId, @RequestParam String path) {
    return ResultData.success(projectBizService.readFile(projectId, path));
  }
}
