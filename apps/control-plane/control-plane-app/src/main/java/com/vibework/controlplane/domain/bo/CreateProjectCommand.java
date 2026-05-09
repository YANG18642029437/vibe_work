package com.vibework.controlplane.domain.bo;

import com.vibework.controlplane.domain.enums.Provider;

public record CreateProjectCommand(String name, String description, Provider provider) {}
