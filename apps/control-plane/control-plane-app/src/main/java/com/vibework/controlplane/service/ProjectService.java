package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;

public interface ProjectService {
  ProjectCardView createProject(CreateProjectCommand command);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  GitRemoteConfigView getGitRemoteConfig(String projectId);

  GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request);

  ProjectSessionView createOrGetSession(String projectId, CreateProjectSessionCommand command);

  ProjectSessionView getSession(String projectId);

  ProjectPreviewView getPreview(String projectId, Integer port);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
