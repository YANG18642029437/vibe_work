package com.vibework.controlplane.agentdialog.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class HttpAgentDialogClientTest {
  @Test
  void keepsAbsoluteAgentDialogEndpoint() {
    HttpAgentDialogClient client = new HttpAgentDialogClient(new ObjectMapper(), "");

    assertEquals(
        "http://agent-dialog.test/v1/sessions",
        client.resolveCreateSessionUri("http://agent-dialog.test/").toString()
    );
  }

  @Test
  void resolvesBrowserRelativeEndpointThroughInternalBase() {
    HttpAgentDialogClient client = new HttpAgentDialogClient(
        new ObjectMapper(),
        "http://web.vibe-work.svc.cluster.local:31080/"
    );

    assertEquals(
        "http://web.vibe-work.svc.cluster.local:31080/opensandbox/sandboxes/sandbox-1/proxy/8787/v1/sessions",
        client.resolveCreateSessionUri("/opensandbox/sandboxes/sandbox-1/proxy/8787").toString()
    );
  }

  @Test
  void rejectsRelativeEndpointWhenInternalBaseIsMissing() {
    HttpAgentDialogClient client = new HttpAgentDialogClient(new ObjectMapper(), "");

    assertThrows(
        IllegalStateException.class,
        () -> client.resolveCreateSessionUri("/opensandbox/sandboxes/sandbox-1/proxy/8787")
    );
  }
}
