package com.vibework.controlplane.session.repository;

import com.vibework.controlplane.session.domain.ProjectRecord;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository {
  ProjectRecord save(ProjectRecord project);

  Optional<ProjectRecord> findById(String projectId);

  List<ProjectRecord> findAll();
}
