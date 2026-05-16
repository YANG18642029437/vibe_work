package com.vibework.controlplane.service;

/**
 * Skill zip 包静态校验结果。
 */
public record SkillPackageValidationResult(
    String entryPath,
    boolean stripSingleRoot,
    String rootDirectory,
    String sha256,
    long fileSize
) {
}
