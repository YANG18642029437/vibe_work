package com.vibework.controlplane.biz;

import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.session.domain.vo.ProjectCardView;
import com.vibework.controlplane.session.domain.vo.ProjectListView;
import com.vibework.controlplane.session.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.session.domain.vo.ProjectSessionView;

public interface ProjectBizService {
  ProjectCardView createProject(String name, String description, Provider provider);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  ProjectSessionView createOrGetSession(String projectId, String browserClientId, String workspacePath);

  ProjectSessionView getSession(String projectId);

  ProjectPreviewView getPreview(String projectId, Integer port);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
