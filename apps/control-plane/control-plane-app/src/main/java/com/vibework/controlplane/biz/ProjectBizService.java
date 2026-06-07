package com.vibework.controlplane.biz;

import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.domain.dto.AgentDialogEventBatchRequest;
import com.vibework.controlplane.domain.dto.UpdateGitRemoteRequest;
import com.vibework.controlplane.domain.vo.GitRemoteConfigView;
import com.vibework.controlplane.domain.vo.ProjectCardView;
import com.vibework.controlplane.domain.vo.ProjectListView;
import com.vibework.controlplane.domain.vo.ProjectPreviewView;
import com.vibework.controlplane.domain.vo.ProjectRuntimeView;
import com.vibework.controlplane.domain.vo.ProjectSessionView;
import java.util.Map;

public interface ProjectBizService {
  ProjectCardView createProject(String name, String description, Provider provider);

  ProjectListView listProjects();

  ProjectCardView getProject(String projectId);

  void deleteProject(String projectId);

  GitRemoteConfigView getGitRemoteConfig(String projectId);

  GitRemoteConfigView updateGitRemoteConfig(String projectId, UpdateGitRemoteRequest request);

  ProjectRuntimeView createOrGetRuntime(String projectId, String browserClientId, String workspacePath);

  ProjectSessionView createOrGetSession(String projectId, String browserClientId, String workspacePath);

  ProjectSessionView getSession(String projectId);

  ProjectPreviewView getPreview(String projectId, Integer port);

  Map<String, Object> receiveAgentDialogEvents(String authorization, AgentDialogEventBatchRequest request);

  Object listFiles(String projectId);

  Object readFile(String projectId, String path);
}
