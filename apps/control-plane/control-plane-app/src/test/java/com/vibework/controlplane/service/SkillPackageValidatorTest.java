package com.vibework.controlplane.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;

class SkillPackageValidatorTest {

  private final SkillPackageValidator validator = new SkillPackageValidator(1024 * 1024, 512);

  @Test
  void acceptsPackageWithSkillMarkdownAtRoot() throws Exception {
    SkillPackageValidationResult result = validator.validate(zipWith("SKILL.md", "# Demo"));

    assertThat(result.entryPath()).isEqualTo("SKILL.md");
    assertThat(result.sha256()).hasSize(64);
    assertThat(result.fileSize()).isGreaterThan(0);
  }

  @Test
  void normalizesSingleRootDirectory() throws Exception {
    SkillPackageValidationResult result = validator.validate(zipWith("demo-skill-0.1.0/SKILL.md", "# Demo"));

    assertThat(result.entryPath()).isEqualTo("SKILL.md");
    assertThat(result.stripSingleRoot()).isTrue();
    assertThat(result.rootDirectory()).isEqualTo("demo-skill-0.1.0");
  }

  @Test
  void rejectsZipSlipEntry() throws Exception {
    byte[] zip = zipWith("../evil.txt", "x");

    assertThatThrownBy(() -> validator.validate(zip))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("unsafe zip entry");
  }

  @Test
  void rejectsPackageWithoutSupportedEntry() throws Exception {
    byte[] zip = zipWith("demo.bin", "x");

    assertThatThrownBy(() -> validator.validate(zip))
        .isInstanceOf(IllegalArgumentException.class)
        .hasMessageContaining("missing SKILL.md, skill.yaml, or README.md");
  }

  private static byte[] zipWith(String name, String content) throws IOException {
    ByteArrayOutputStream output = new ByteArrayOutputStream();
    try (ZipOutputStream zip = new ZipOutputStream(output, StandardCharsets.UTF_8)) {
      zip.putNextEntry(new ZipEntry(name));
      zip.write(content.getBytes(StandardCharsets.UTF_8));
      zip.closeEntry();
    }
    return output.toByteArray();
  }
}
