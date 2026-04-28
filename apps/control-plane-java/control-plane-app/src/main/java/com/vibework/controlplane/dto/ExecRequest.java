package com.vibework.controlplane.dto;

public record ExecRequest(String command, Integer timeoutMs) {
}
