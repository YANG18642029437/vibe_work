package com.vibework.controlplane.session.service;

import com.vibework.controlplane.session.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.session.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.session.domain.vo.ProjectCardView;
import com.vibework.controlplane.session.domain.vo.ProjectListView;
import com.vibework.controlplane.session.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.session.domain.vo.ProjectSessionView;

public interface AgentSessionService {
  ProjectCardView createProject(CreateProjectCommand command);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  ProjectSessionView createOrGetProjectSession(String projectId, CreateProjectSessionCommand command);

  ProjectSessionView getProjectSession(String projectId);

  ProjectPreviewView getProjectPreview(String projectId, Integer requestedPort);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
