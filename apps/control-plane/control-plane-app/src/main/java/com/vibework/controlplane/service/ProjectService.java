package com.vibework.controlplane.service;

import com.vibework.controlplane.session.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.session.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.session.domain.vo.ProjectCardView;
import com.vibework.controlplane.session.domain.vo.ProjectListView;
import com.vibework.controlplane.session.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.session.domain.vo.ProjectSessionView;

public interface ProjectService {
  ProjectCardView createProject(CreateProjectCommand command);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  ProjectSessionView createOrGetSession(String projectId, CreateProjectSessionCommand command);

  ProjectSessionView getSession(String projectId);

  ProjectPreviewView getPreview(String projectId, Integer port);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
