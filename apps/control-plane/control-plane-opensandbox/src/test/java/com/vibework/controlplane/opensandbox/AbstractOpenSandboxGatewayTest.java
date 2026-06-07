package com.vibework.controlplane.opensandbox;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.alibaba.opensandbox.sandbox.domain.models.sandboxes.Volume;
import com.vibework.controlplane.domain.enums.Provider;
import com.vibework.controlplane.opensandbox.config.OpenSandboxProperties;
import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import com.vibework.controlplane.sandbox.domain.dto.CreateSandboxRequest;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AbstractOpenSandboxGatewayTest {
  @Test
  void createsWorkspacePvcVolumeWhenPersistenceEnabled() {
    OpenSandboxGateway gateway = new OpenSandboxGateway(properties(true), Clock.systemUTC());

    List<Volume> volumes = gateway.workspaceVolumesFor(new CreateSandboxRequest(
        "project_ABC_123",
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
    OpenSandboxGateway gateway = new OpenSandboxGateway(properties(false), Clock.systemUTC());

    List<Volume> volumes = gateway.workspaceVolumesFor(new CreateSandboxRequest(
        "project_ABC_123",
        Provider.CODEX,
        "codex_app_server",
        "/workspace/projects/ws-1"
    ));

    assertTrue(volumes.isEmpty());
  }

  @Test
  void rejectsPvcPersistentStorageDeletionWhenOfficialSdkHasNoDeleteApi() {
    OpenSandboxGateway gateway = new OpenSandboxGateway(properties(true), Clock.systemUTC());

    assertThrows(
        UnsupportedOperationException.class,
        () -> gateway.deletePersistentStorage(new SandboxPersistentStorage("pvc", "vibe-work-project-test"))
    );
  }

  @Test
  @SuppressWarnings("unchecked")
  void injectsGatewayAndControlPlaneEnvIntoSandbox() throws Exception {
    OpenSandboxGateway gateway = new OpenSandboxGateway(propertiesWithGateway(), Clock.systemUTC());
    var method = AbstractOpenSandboxGateway.class.getDeclaredMethod("agentDialogEnv");
    method.setAccessible(true);

    Map<String, String> env = (Map<String, String>) method.invoke(gateway);

    assertEquals("true", env.get("VIBE_WORK_LLM_GATEWAY_ENABLED"));
    assertEquals("http://gateway.test/v1", env.get("VIBE_WORK_LLM_GATEWAY_BASE_URL"));
    assertEquals("sk-test", env.get("VIBE_WORK_LLM_GATEWAY_API_KEY"));
    assertEquals("60000", env.get("VIBE_WORK_LLM_GATEWAY_TIMEOUT_MS"));
    assertEquals(
        "[{\"id\":\"kimi-k2.6\",\"label\":\"Kimi K2.6\",\"provider\":\"codex\",\"runnerMode\":\"codex_app_server\"}]",
        env.get("VIBE_WORK_LLM_GATEWAY_MODELS_JSON")
    );
    assertEquals("http://control-plane.vibe-work.svc.cluster.local:8080", env.get("CONTROL_PLANE_BASE_URL"));
    assertEquals(
        "http://control-plane.vibe-work.svc.cluster.local:8080/internal/agent-dialog/events",
        env.get("CONTROL_PLANE_CALLBACK_URL")
    );
    assertFalse(env.containsKey("OPENAI_BASE_URL"));
    assertFalse(env.containsKey("OPENAI_API_KEY"));
    assertFalse(env.containsKey("VIBE_WORK_ANTHROPIC_BASE_URL"));
    assertFalse(env.containsKey("VIBE_WORK_ANTHROPIC_AUTH_TOKEN"));
  }

  @Test
  void rewritesServerProxyEndpointToSameOriginPath() throws Exception {
    OpenSandboxGateway gateway = new OpenSandboxGateway(propertiesWithPublicEndpoint("same-origin"), Clock.systemUTC());
    var method = AbstractOpenSandboxGateway.class.getDeclaredMethod("normalizeEndpoint", String.class);
    method.setAccessible(true);

    String endpoint = (String) method.invoke(
        gateway,
        "opensandbox-server.vibe-work.svc.cluster.local/sandboxes/sandbox-1/proxy/8787"
    );

    assertEquals("/sandboxes/sandbox-1/proxy/8787", endpoint);
  }

  @Test
  void rewritesServerProxyEndpointToConfiguredPublicBase() throws Exception {
    OpenSandboxGateway gateway = new OpenSandboxGateway(propertiesWithPublicEndpoint("https://vibe.example.com"), Clock.systemUTC());
    var method = AbstractOpenSandboxGateway.class.getDeclaredMethod("normalizeEndpoint", String.class);
    method.setAccessible(true);

    String endpoint = (String) method.invoke(
        gateway,
        "http://opensandbox-server.vibe-work.svc.cluster.local/sandboxes/sandbox-1/proxy/8787"
    );

    assertEquals("https://vibe.example.com/sandboxes/sandbox-1/proxy/8787", endpoint);
  }

  @Test
  void rewritesServerProxyEndpointToRelativePublicBase() throws Exception {
    OpenSandboxGateway gateway = new OpenSandboxGateway(propertiesWithPublicEndpoint("/opensandbox"), Clock.systemUTC());
    var method = AbstractOpenSandboxGateway.class.getDeclaredMethod("normalizeEndpoint", String.class);
    method.setAccessible(true);

    String endpoint = (String) method.invoke(
        gateway,
        "http://opensandbox-server.vibe-work.svc.cluster.local/sandboxes/sandbox-1/proxy/8787"
    );

    assertEquals("/opensandbox/sandboxes/sandbox-1/proxy/8787", endpoint);
  }

  private OpenSandboxProperties properties(boolean workspacePersistenceEnabled) {
    return new OpenSandboxProperties(
        "http://127.0.0.1:8081",
        "",
        false,
        "",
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
        "ReadWriteOnce,ReadWriteMany",
        "",
        "",
        "",
        "",
        ""
    );
  }

  private OpenSandboxProperties propertiesWithGateway() {
    return new OpenSandboxProperties(
        "http://127.0.0.1:8081",
        "",
        false,
        "",
        "opensandbox/code-interpreter:v1.0.2",
        "",
        "danger-full-access",
        8787,
        3600,
        Map.of("cpu", "1000m", "memory", "1Gi"),
        "sk-test",
        "http://gateway.test/v1",
        true,
        "project-workspace",
        "vibe-work",
        true,
        false,
        "fast-ssd",
        "10Gi",
        "ReadWriteOnce,ReadWriteMany",
        "60000",
        "[{\"id\":\"kimi-k2.6\",\"label\":\"Kimi K2.6\",\"provider\":\"codex\",\"runnerMode\":\"codex_app_server\"}]",
        "http://control-plane.vibe-work.svc.cluster.local:8080/",
        "http://control-plane.vibe-work.svc.cluster.local:8080/internal/agent-dialog/events",
        ""
    );
  }

  private OpenSandboxProperties propertiesWithPublicEndpoint(String publicEndpointBaseUrl) {
    return new OpenSandboxProperties(
        "http://127.0.0.1:8081",
        "",
        true,
        publicEndpointBaseUrl,
        "opensandbox/code-interpreter:v1.0.2",
        "",
        "danger-full-access",
        8787,
        3600,
        Map.of("cpu", "1000m", "memory", "1Gi"),
        "",
        "",
        true,
        "project-workspace",
        "vibe-work",
        true,
        false,
        "fast-ssd",
        "10Gi",
        "ReadWriteOnce,ReadWriteMany",
        "",
        "",
        "",
        "",
        ""
    );
  }
}
