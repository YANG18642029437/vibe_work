package com.vibework.controlplane.session;

import java.util.List;
import java.util.Optional;

interface ProjectRepository {
  ProjectRecord save(ProjectRecord project);

  Optional<ProjectRecord> findById(String projectId);

  List<ProjectRecord> findAll();
}
