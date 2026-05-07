package com.vibework.controlplane.session;

import com.vibework.controlplane.common.Provider;

public record CreateProjectCommand(String name, String description, Provider provider) {}
