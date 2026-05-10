package com.vibework.controlplane.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.vibework.controlplane.config.properties.SandboxRuntimeProperties;
import com.vibework.controlplane.sandbox.domain.enums.SandboxMode;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.context.ConfigurationPropertiesAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class SandboxRuntimePropertiesTest {
  private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
      .withConfiguration(AutoConfigurations.of(ConfigurationPropertiesAutoConfiguration.class))
      .withUserConfiguration(TestConfig.class);

  @Test
  void defaultsToFakeModeWhenModeAndLegacyFlagMissing() {
    contextRunner
        .withPropertyValues(
            "vibe-work.fake-sandbox=",
            "vibe-work.sandbox.mode="
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(SandboxMode.FAKE_SANDBOX, properties.resolvedMode());
        });
  }

  @Test
  void fallsBackToLegacyFlagWhenModeMissing() {
    contextRunner
        .withPropertyValues(
            "vibe-work.fake-sandbox=false",
            "vibe-work.sandbox.mode="
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(Boolean.FALSE, properties.getFakeSandbox());
          assertEquals(SandboxMode.OPEN_SANDBOX, properties.resolvedMode());
        });
  }

  @Test
  void openSandboxModeOverridesLegacyFlagWhenBothProvided() {
    contextRunner
        .withPropertyValues(
            "vibe-work.fake-sandbox=true",
            "vibe-work.sandbox.mode=openSandbox"
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(SandboxMode.OPEN_SANDBOX, properties.resolvedMode());
        });
  }

  @Test
  void mapsLegacyDockerAndKubernetesModesToOpenSandbox() {
    contextRunner
        .withPropertyValues("vibe-work.sandbox.mode=dockerOpenSandbox")
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(SandboxMode.OPEN_SANDBOX, properties.resolvedMode());
        });

    contextRunner
        .withPropertyValues("vibe-work.sandbox.mode=kubernetesOpenSandbox")
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(SandboxMode.OPEN_SANDBOX, properties.resolvedMode());
        });
  }

  @Test
  void throwsForUnsupportedMode() {
    contextRunner
        .withPropertyValues("vibe-work.sandbox.mode=unsupported-mode")
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertThrows(IllegalArgumentException.class, properties::resolvedMode);
        });
  }

  @Test
  void bindsFakeModeFieldsFromSandboxPrefix() {
    contextRunner
        .withPropertyValues(
            "vibe-work.sandbox.fake.agent-dialog-base-url=http://127.0.0.1:9787",
            "vibe-work.sandbox.fake.preview-port=9731"
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals("http://127.0.0.1:9787", properties.resolvedFakeAgentDialogBaseUrl());
          assertEquals(9731, properties.resolvedFakePreviewPort());
        });
  }

  @Test
  void bindsOpenSandboxWorkspacePersistenceFields() {
    contextRunner
        .withPropertyValues(
            "vibe-work.sandbox.opensandbox.workspace-persistence-enabled=true",
            "vibe-work.sandbox.opensandbox.workspace-volume-name=project-workspace",
            "vibe-work.sandbox.opensandbox.workspace-volume-claim-prefix=vibe-work-test",
            "vibe-work.sandbox.opensandbox.workspace-volume-create-if-not-exists=true",
            "vibe-work.sandbox.opensandbox.workspace-volume-delete-on-sandbox-termination=false",
            "vibe-work.sandbox.opensandbox.workspace-volume-storage-class=fast-ssd",
            "vibe-work.sandbox.opensandbox.workspace-volume-storage=10Gi",
            "vibe-work.sandbox.opensandbox.workspace-volume-access-modes=ReadWriteOnce,ReadWriteMany"
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          SandboxRuntimeProperties.OpenSandboxConfig config =
              properties.resolvedOpenSandboxConfig();
          assertEquals(Boolean.TRUE, config.getWorkspacePersistenceEnabled());
          assertEquals("project-workspace", config.getWorkspaceVolumeName());
          assertEquals("vibe-work-test", config.getWorkspaceVolumeClaimPrefix());
          assertEquals(Boolean.TRUE, config.getWorkspaceVolumeCreateIfNotExists());
          assertEquals(Boolean.FALSE, config.getWorkspaceVolumeDeleteOnSandboxTermination());
          assertEquals("fast-ssd", config.getWorkspaceVolumeStorageClass());
          assertEquals("10Gi", config.getWorkspaceVolumeStorage());
          assertEquals("ReadWriteOnce,ReadWriteMany", config.getWorkspaceVolumeAccessModes());
        });
  }

  @Configuration(proxyBeanMethods = false)
  @EnableConfigurationProperties(SandboxRuntimeProperties.class)
  static class TestConfig {
  }
}
