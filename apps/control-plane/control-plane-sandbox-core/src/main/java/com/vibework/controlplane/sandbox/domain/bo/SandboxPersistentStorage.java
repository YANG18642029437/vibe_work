package com.vibework.controlplane.sandbox.domain.bo;

/**
 * Sandbox 工作空间持久化存储标识。
 */
public record SandboxPersistentStorage(
    /** 存储类型，例如 local_path 或 pvc。 */
    String kind,
    /** 持久化存储 key；fake 模式为本地路径，OpenSandbox 模式为 PVC/volume claim name。 */
    String key
) {}
