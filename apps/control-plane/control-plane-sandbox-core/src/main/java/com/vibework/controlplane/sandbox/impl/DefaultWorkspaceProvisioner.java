package com.vibework.controlplane.sandbox.impl;

import com.vibework.controlplane.sandbox.interfaces.WorkspaceProvisioner;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

public class DefaultWorkspaceProvisioner implements WorkspaceProvisioner {
  private static final String DEFAULT_BOOTSTRAP_CONTENT = """
      # Workspace Initialized

      This workspace is prepared by fakeSandbox mode.
      """;

  private final boolean seedWorkspaceFile;
  private final String seedFileName;
  private final String seedFileContent;

  public DefaultWorkspaceProvisioner(boolean seedWorkspaceFile, String seedFileName) {
    this(seedWorkspaceFile, seedFileName, DEFAULT_BOOTSTRAP_CONTENT);
  }

  public DefaultWorkspaceProvisioner(boolean seedWorkspaceFile, String seedFileName, String seedFileContent) {
    this.seedWorkspaceFile = seedWorkspaceFile;
    this.seedFileName = seedFileName == null || seedFileName.isBlank() ? "README.md" : seedFileName;
    this.seedFileContent = seedFileContent == null ? DEFAULT_BOOTSTRAP_CONTENT : seedFileContent;
  }

  @Override
  public void ensureWorkspaceReady(String workspacePath, String statePath) {
    if (workspacePath == null || workspacePath.isBlank()) {
      return;
    }
    Path workspace = Paths.get(workspacePath);
    try {
      Files.createDirectories(workspace);
      if (statePath != null && !statePath.isBlank()) {
        Files.createDirectories(Paths.get(statePath));
      }
      if (!seedWorkspaceFile || !isDirectoryEmpty(workspace)) {
        return;
      }
      Path seedFile = workspace.resolve(seedFileName);
      if (Files.exists(seedFile)) {
        return;
      }
      Files.writeString(seedFile, seedFileContent, StandardCharsets.UTF_8);
    } catch (IOException exception) {
      throw new IllegalStateException("WORKSPACE_PROVISION_FAILED:" + workspacePath, exception);
    }
  }

  private boolean isDirectoryEmpty(Path workspace) throws IOException {
    try (DirectoryStream<Path> stream = Files.newDirectoryStream(workspace)) {
      for (Path item : stream) {
        String name = item.getFileName() == null ? "" : item.getFileName().toString();
        if (".agent-state".equals(name)) {
          continue;
        }
        return false;
      }
      return true;
    }
  }
}
