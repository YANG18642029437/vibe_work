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
          assertEquals(SandboxMode.DOCKER_OPEN_SANDBOX, properties.resolvedMode());
        });
  }

  @Test
  void modeOverridesLegacyFlagWhenBothProvided() {
    contextRunner
        .withPropertyValues(
            "vibe-work.fake-sandbox=true",
            "vibe-work.sandbox.mode=kubernetesOpenSandbox"
        )
        .run(context -> {
          SandboxRuntimeProperties properties = context.getBean(SandboxRuntimeProperties.class);
          assertEquals(SandboxMode.KUBERNETES_OPEN_SANDBOX, properties.resolvedMode());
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

  @Configuration(proxyBeanMethods = false)
  @EnableConfigurationProperties(SandboxRuntimeProperties.class)
  static class TestConfig {
  }
}
