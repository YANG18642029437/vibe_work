package com.vibework.controlplane.service.impl;

import com.vibework.controlplane.service.ProjectService;
import com.vibework.controlplane.session.service.AgentSessionService;
import com.vibework.controlplane.session.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.session.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.session.domain.vo.ProjectCardView;
import com.vibework.controlplane.session.domain.vo.ProjectListView;
import com.vibework.controlplane.session.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.session.domain.vo.ProjectSessionView;
import org.springframework.stereotype.Service;

@Service
public class ProjectServiceImpl implements ProjectService {
  private final AgentSessionService agentSessionService;

  public ProjectServiceImpl(AgentSessionService agentSessionService) {
    this.agentSessionService = agentSessionService;
  }

  @Override
  public ProjectCardView createProject(CreateProjectCommand command) {
    return agentSessionService.createProject(command);
  }

  @Override
  public ProjectListView listProjects() {
    return agentSessionService.listProjects();
  }

  @Override
  public ProjectCardView getProject(String projectId) {
    return agentSessionService.getProject(projectId);
  }

  @Override
  public ProjectSessionView createOrGetSession(String projectId, CreateProjectSessionCommand command) {
    return agentSessionService.createOrGetProjectSession(projectId, command);
  }

  @Override
  public ProjectSessionView getSession(String projectId) {
    return agentSessionService.getProjectSession(projectId);
  }

  @Override
  public ProjectPreviewView getPreview(String projectId, Integer port) {
    return agentSessionService.getProjectPreview(projectId, port);
  }

  @Override
  public Object listFiles(String projectId) {
    return agentSessionService.listFiles(projectId);
  }

  @Override
  public Object readFile(String projectId, String path) {
    return agentSessionService.readFile(projectId, path);
  }
}
