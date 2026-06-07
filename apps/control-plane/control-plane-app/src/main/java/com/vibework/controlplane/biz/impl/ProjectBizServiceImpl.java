package com.vibework.controlplane.biz.impl;

import com.vibework.controlplane.biz.ProjectBizService;
import com.vibework.controlplane.domain.dto.AgentDialogEventBatchRequest;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.service.ProjectService;
import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectRuntimeView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class ProjectBizServiceImpl implements ProjectBizService {
  private final ProjectService projectService;

  public ProjectBizServiceImpl(ProjectService projectService) {
    this.projectService = projectService;
  }

  @Override
  public ProjectCardView createProject(String name, String description, Provider provider) {
    return projectService.createProject(new CreateProjectCommand(name, description, provider));
  }

  @Override
  public ProjectListView listProjects() {
    return projectService.listProjects();
  }

  @Override
  public ProjectCardView getProject(String projectId) {
    return projectService.getProject(projectId);
  }

  @Override
  public void deleteProject(String projectId) {
    projectService.deleteProject(projectId);
  }

  @Override
  public GitRemoteConfigView getGitRemoteConfig(String projectId) {
    return projectService.getGitRemoteConfig(projectId);
  }

  @Override
  public GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request) {
    return projectService.updateGitRemoteConfig(projectId, request);
  }

  @Override
  public ProjectRuntimeView createOrGetRuntime(String projectId, String browserClientId, String workspacePath) {
    return projectService.createOrGetRuntime(
        projectId,
        new CreateProjectSessionCommand(browserClientId, workspacePath)
    );
  }

  @Override
  public ProjectSessionView createOrGetSession(String projectId, String browserClientId, String workspacePath) {
    return projectService.createOrGetSession(
        projectId,
        new CreateProjectSessionCommand(browserClientId, workspacePath)
    );
  }

  @Override
  public ProjectSessionView getSession(String projectId) {
    return projectService.getSession(projectId);
  }

  @Override
  public ProjectPreviewView getPreview(String projectId, Integer port) {
    return projectService.getPreview(projectId, port);
  }

  @Override
  public Map<String, Object> receiveAgentDialogEvents(String authorization, AgentDialogEventBatchRequest request) {
    return projectService.receiveAgentDialogEvents(authorization, request);
  }

  @Override
  public Object listFiles(String projectId) {
    return projectService.listFiles(projectId);
  }

  @Override
  public Object readFile(String projectId, String path) {
    return projectService.readFile(projectId, path);
  }
}
