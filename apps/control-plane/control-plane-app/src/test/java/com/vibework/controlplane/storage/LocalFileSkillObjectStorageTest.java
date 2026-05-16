package com.vibework.controlplane.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vibework.controlplane.config.properties.SkillStorageProperties;
import java.io.ByteArrayInputStream;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalFileSkillObjectStorageTest {
  @TempDir
  Path tempDir;

  @Test
  void storesAndReadsSkillPackageUnderLocalRoot() throws Exception {
    SkillStorageProperties properties = new SkillStorageProperties();
    properties.setProvider("local_file");
    properties.setLocalRoot(tempDir.toString());
    LocalFileSkillObjectStorage storage = new LocalFileSkillObjectStorage(properties);
    byte[] bytes = "skill-package".getBytes();

    StoredSkillObject stored = storage.put(new PutSkillObjectCommand(
        "workspace-preview/0.1.0/test.zip",
        new ByteArrayInputStream(bytes),
        bytes.length,
        "application/zip",
        "workspace-preview.zip",
        "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    ));

    assertThat(stored.provider()).isEqualTo("local_file");
    assertThat(stored.bucketName()).isEqualTo("local-dev");
    assertThat(stored.objectKey()).isEqualTo("vibe-work/skills/workspace-preview/0.1.0/test.zip");
    assertThat(storage.exists(stored.objectKey())).isTrue();
    try (SkillObjectStream stream = storage.openStream(stored.objectKey())) {
      assertThat(stream.inputStream().readAllBytes()).isEqualTo(bytes);
      assertThat(stream.contentType()).isEqualTo("application/zip");
      assertThat(stream.contentLength()).isEqualTo(bytes.length);
    }

    storage.delete(stored.objectKey());
    assertThat(storage.exists(stored.objectKey())).isFalse();
  }

  @Test
  void rejectsUnsafeObjectKeys() {
    SkillStorageProperties properties = new SkillStorageProperties();
    properties.setProvider("local_file");
    properties.setLocalRoot(tempDir.toString());
    LocalFileSkillObjectStorage storage = new LocalFileSkillObjectStorage(properties);

    assertThatThrownBy(() -> storage.exists("../bad.zip"))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("invalid skill object key");
  }
}
