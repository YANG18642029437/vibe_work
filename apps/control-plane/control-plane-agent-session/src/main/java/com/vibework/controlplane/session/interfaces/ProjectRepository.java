package com.vibework.controlplane.session.interfaces;

import com.vibework.controlplane.domain.entity.ProjectRecord;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository {
  ProjectRecord save(ProjectRecord project);

  Optional<ProjectRecord> findById(String projectId);

  List<ProjectRecord> findAll();
}
