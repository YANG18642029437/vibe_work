package com.vibework.controlplane.sandbox.interfaces;

public interface WorkspaceProvisioner {
  WorkspaceProvisioner NOOP = (workspacePath, statePath) -> {
  };

  void ensureWorkspaceReady(String workspacePath, String statePath);
}
