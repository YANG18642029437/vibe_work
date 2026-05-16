package com.vibework.controlplane.service;

import com.vibework.controlplane.domain.dto.CreateSkillRequest;
import com.vibework.controlplane.domain.dto.UpdateSkillRequest;
import com.vibework.controlplane.domain.vo.SkillCatalogView;
import com.vibework.controlplane.domain.vo.SkillListView;
import com.vibework.controlplane.domain.vo.SkillResolveView;
import com.vibework.controlplane.domain.vo.SkillVersionView;
import com.vibework.controlplane.domain.vo.SkillView;
import org.springframework.web.multipart.MultipartFile;

/**
 * Skill Center 领域服务。
 */
public interface SkillService {
  SkillView create(CreateSkillRequest request);

  SkillListView list(String sourceType, String categoryCode, String status);

  SkillView update(String skillCode, UpdateSkillRequest request);

  SkillVersionView uploadVersion(String skillCode, String versionName, String changeLog, String createdBy, boolean upsertDraft, MultipartFile file);

  SkillVersionView publishVersion(String skillCode, String versionName, String publishedBy);

  SkillVersionView archiveVersion(String skillCode, String versionName);

  SkillCatalogView agentDialogCatalog();

  SkillResolveView resolve(String skillCode, String versionName);
}
