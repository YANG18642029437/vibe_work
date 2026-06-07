package com.vibework.controlplane.sandbox.impl;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.vibework.controlplane.sandbox.domain.bo.SandboxPersistentStorage;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class FakeSandboxGatewayTest {
  @TempDir
  Path tempDir;

  @Test
  void deletesLocalPathPersistentStorageRecursively() throws Exception {
    Path workspace = tempDir.resolve("workspace");
    Files.createDirectories(workspace.resolve(".agent-state"));
    Files.writeString(workspace.resolve("README.md"), "demo");
    Files.writeString(workspace.resolve(".agent-state").resolve("state.json"), "{}");
    FakeSandboxGateway gateway = new FakeSandboxGateway("http://127.0.0.1:8787", Clock.systemUTC(), 4173);

    gateway.deletePersistentStorage(new SandboxPersistentStorage("local_path", workspace.toString()));

    assertFalse(Files.exists(workspace));
  }

  @Test
  void rejectsUnsupportedPersistentStorageKind() {
    FakeSandboxGateway gateway = new FakeSandboxGateway("http://127.0.0.1:8787", Clock.systemUTC(), 4173);

    assertThrows(
        UnsupportedOperationException.class,
        () -> gateway.deletePersistentStorage(new SandboxPersistentStorage("pvc", "claim-name"))
    );
  }
}
