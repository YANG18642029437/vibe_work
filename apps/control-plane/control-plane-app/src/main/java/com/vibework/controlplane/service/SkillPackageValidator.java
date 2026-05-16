package com.vibework.controlplane.service;

import java.io.ByteArrayInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Skill zip 包静态校验器，只检查结构和安全边界，不执行包内任何内容。
 */
public class SkillPackageValidator {
  private static final List<String> ENTRY_CANDIDATES = List.of("SKILL.md", "skill.yaml", "README.md");

  private final long maxUploadBytes;
  private final int maxFileEntries;

  public SkillPackageValidator(long maxUploadBytes, int maxFileEntries) {
    this.maxUploadBytes = maxUploadBytes;
    this.maxFileEntries = maxFileEntries;
  }

  public SkillPackageValidationResult validate(byte[] zipBytes) {
    if (zipBytes == null || zipBytes.length == 0) {
      throw new IllegalArgumentException("skill package is empty");
    }
    if (zipBytes.length > maxUploadBytes) {
      throw new IllegalArgumentException("skill package exceeds max upload bytes");
    }

    List<String> entries = readEntries(zipBytes);
    if (entries.isEmpty()) {
      throw new IllegalArgumentException("skill package has no files");
    }
    String singleRoot = detectSingleRoot(entries);
    List<String> normalized = entries.stream()
        .map(entry -> stripRoot(entry, singleRoot))
        .toList();
    String entryPath = ENTRY_CANDIDATES.stream()
        .filter(normalized::contains)
        .findFirst()
        .orElseThrow(() -> new IllegalArgumentException("missing SKILL.md, skill.yaml, or README.md"));

    return new SkillPackageValidationResult(
        entryPath,
        singleRoot != null,
        singleRoot,
        sha256(zipBytes),
        zipBytes.length
    );
  }

  private List<String> readEntries(byte[] zipBytes) {
    List<String> entries = new ArrayList<>();
    try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(zipBytes))) {
      ZipEntry entry;
      while ((entry = zip.getNextEntry()) != null) {
        String name = normalizeEntryName(entry.getName());
        if (entry.isDirectory()) {
          continue;
        }
        entries.add(name);
        if (entries.size() > maxFileEntries) {
          throw new IllegalArgumentException("skill package has too many files");
        }
      }
    } catch (IllegalArgumentException error) {
      throw error;
    } catch (Exception error) {
      throw new IllegalArgumentException("invalid zip package", error);
    }
    return entries;
  }

  private String normalizeEntryName(String rawName) {
    if (rawName == null || rawName.isBlank()) {
      throw new IllegalArgumentException("unsafe zip entry");
    }
    String name = rawName.replace('\\', '/');
    if (name.startsWith("/") || name.matches("^[A-Za-z]:/.*")) {
      throw new IllegalArgumentException("unsafe zip entry");
    }
    for (String part : name.split("/")) {
      if (part.isBlank() || ".".equals(part) || "..".equals(part)) {
        throw new IllegalArgumentException("unsafe zip entry");
      }
    }
    return name;
  }

  private String detectSingleRoot(List<String> entries) {
    String root = null;
    for (String entry : entries) {
      int slash = entry.indexOf('/');
      if (slash < 0) {
        return null;
      }
      String currentRoot = entry.substring(0, slash);
      if (root == null) {
        root = currentRoot;
      } else if (!root.equals(currentRoot)) {
        return null;
      }
    }
    return root;
  }

  private String stripRoot(String entry, String root) {
    if (root == null) {
      return entry;
    }
    return entry.substring(root.length() + 1);
  }

  private String sha256(byte[] bytes) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(digest.digest(bytes));
    } catch (NoSuchAlgorithmException error) {
      throw new IllegalStateException("SHA-256 digest is unavailable", error);
    }
  }
}
