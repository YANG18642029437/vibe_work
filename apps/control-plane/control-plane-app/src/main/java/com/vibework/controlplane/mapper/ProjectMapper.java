package com.vibework.controlplane.mapper;

import com.vibework.controlplane.domain.entity.ProjectRecord;
import com.vibework.controlplane.session.interfaces.ProjectRepository;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Repository;

@Repository
public class ProjectMapper implements ProjectRepository {
  private final Map<String, ProjectRecord> projects = new ConcurrentHashMap<>();

  @Override
  public ProjectRecord save(ProjectRecord project) {
    projects.put(project.projectId(), project);
    return project;
  }

  @Override
  public Optional<ProjectRecord> findById(String projectId) {
    return Optional.ofNullable(projects.get(projectId));
  }

  @Override
  public List<ProjectRecord> findAll() {
    List<ProjectRecord> records = new ArrayList<>(projects.values());
    records.sort(Comparator.comparing(ProjectRecord::updatedAt).reversed());
    return records;
  }
}
