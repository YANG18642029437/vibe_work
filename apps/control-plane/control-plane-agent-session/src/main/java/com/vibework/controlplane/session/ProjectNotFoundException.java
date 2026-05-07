package com.vibework.controlplane.session;

public class ProjectNotFoundException extends RuntimeException {
  public ProjectNotFoundException(String projectId) {
    super("PROJECT_NOT_FOUND:" + projectId);
  }
}
