package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.bo.CreateProjectCommand;
import com.vibework.controlplane.domain.bo.CreateProjectSessionCommand;
import com.vibework.controlplane.domain.dto.AgentDialogEventBatchRequest;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectRuntimeView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import java.util.Map;

public interface ProjectService {
  ProjectCardView createProject(CreateProjectCommand command);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  void deleteProject(String projectId);

  GitRemoteConfigView getGitRemoteConfig(String projectId);

  GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request);

  ProjectRuntimeView createOrGetRuntime(String projectId, CreateProjectSessionCommand command);

  ProjectSessionView createOrGetSession(String projectId, CreateProjectSessionCommand command);

  ProjectSessionView getSession(String projectId);

  ProjectPreviewView getPreview(String projectId, Integer port);

  Map<String, Object> receiveAgentDialogEvents(String authorization, AgentDialogEventBatchRequest request);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
