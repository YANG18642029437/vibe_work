package com.vibework.controlplane.opensandbox;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.Volume;
import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AbstractOpenSandboxGatewayTest {
  @Test
  void createsWorkspacePvcVolumeWhenPersistenceEnabled() {
    DockerOpenSandboxGateway gateway = new DockerOpenSandboxGateway(properties(true), Clock.systemUTC());

    List<Volume> volumes = gateway.workspaceVolumesFor(new CreateSandboxRequest(
        "project_ABC_123",
        "as_1",
        Provider.CODEX,
        "codex_app_server",
        "/workspace/projects/ws-1"
    ));

    assertEquals(1, volumes.size());
    Volume volume = volumes.getFirst();
    assertEquals("project-workspace", volume.getName());
    assertEquals("/workspace/projects/ws-1", volume.getMountPath());
    assertEquals("vibe-work-project-abc-123", volume.getPvc().getClaimName());
    assertTrue(volume.getPvc().getCreateIfNotExists());
    assertEquals("fast-ssd", volume.getPvc().getStorageClass());
    assertEquals("10Gi", volume.getPvc().getStorage());
    assertEquals(List.of("ReadWriteOnce", "ReadWriteMany"), volume.getPvc().getAccessModes());
  }

  @Test
  void skipsWorkspaceVolumeWhenPersistenceDisabled() {
    DockerOpenSandboxGateway gateway = new DockerOpenSandboxGateway(properties(false), Clock.systemUTC());

    List<Volume> volumes = gateway.workspaceVolumesFor(new CreateSandboxRequest(
        "project_ABC_123",
        "as_1",
        Provider.CODEX,
        "codex_app_server",
        "/workspace/projects/ws-1"
    ));

    assertTrue(volumes.isEmpty());
  }

  private OpenSandboxProperties properties(boolean workspacePersistenceEnabled) {
    return new OpenSandboxProperties(
        "http://127.0.0.1:8081",
        "",
        false,
        "opensandbox/code-interpreter:v1.0.2",
        "",
        "danger-full-access",
        8787,
        3600,
        Map.of("cpu", "1000m", "memory", "1Gi"),
        "",
        "",
        workspacePersistenceEnabled,
        "project-workspace",
        "vibe-work",
        true,
        false,
        "fast-ssd",
        "10Gi",
        "ReadWriteOnce,ReadWriteMany"
    );
  }
}
