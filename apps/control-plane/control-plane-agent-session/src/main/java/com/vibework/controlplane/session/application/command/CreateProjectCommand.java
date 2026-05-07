package com.vibework.controlplane.session.application.command;

import com.vibework.controlplane.common.Provider;

public record CreateProjectCommand(String name, String description, Provider provider) {}
