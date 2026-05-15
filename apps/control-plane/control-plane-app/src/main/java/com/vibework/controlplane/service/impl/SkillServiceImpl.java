package com.vibework.controlplane.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.vibework.controlplane.common.exception.BizException;
import com.vibework.controlplane.config.properties.SkillStorageProperties;
import com.vibework.controlplane.domain.dto.CreateSkillRequest;
import com.vibework.controlplane.domain.dto.UpdateSkillRequest;
import com.vibework.controlplane.domain.entity.Skill;
import com.vibework.controlplane.domain.entity.SkillArtifact;
import com.vibework.controlplane.domain.entity.SkillCategory;
import com.vibework.controlplane.domain.entity.SkillVersion;
import com.vibework.controlplane.domain.enums.SkillSourceType;
import com.vibework.controlplane.domain.vo.SkillCatalogItemView;
import com.vibework.controlplane.domain.vo.SkillCatalogView;
import com.vibework.controlplane.domain.vo.SkillCategoryView;
import com.vibework.controlplane.domain.vo.SkillListView;
import com.vibework.controlplane.domain.vo.SkillResolveView;
import com.vibework.controlplane.domain.vo.SkillVersionView;
import com.vibework.controlplane.domain.vo.SkillView;
import com.vibework.controlplane.mapper.SkillArtifactMapper;
import com.vibework.controlplane.mapper.SkillCategoryMapper;
import com.vibework.controlplane.mapper.SkillMapper;
import com.vibework.controlplane.mapper.SkillVersionMapper;
import com.vibework.controlplane.service.SkillPackageValidationResult;
import com.vibework.controlplane.service.SkillPackageValidator;
import com.vibework.controlplane.service.SkillService;
import com.vibework.controlplane.storage.PutSkillObjectCommand;
import com.vibework.controlplane.storage.SkillObjectStorage;
import com.vibework.controlplane.storage.StoredSkillObject;
import java.io.ByteArrayInputStream;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Skill Center 默认实现，只管理元数据和对象存储制品，不进入 sandbox 文件系统。
 */
@Service
public class SkillServiceImpl implements SkillService {
  private static final Pattern SKILL_CODE_PATTERN = Pattern.compile("^[a-z0-9][a-z0-9-]{1,94}[a-z0-9]$");
  private static final Pattern VERSION_PATTERN = Pattern.compile("^[0-9]+\\.[0-9]+\\.[0-9]+(-[A-Za-z0-9.-]+)?$");

  private final SkillMapper skillMapper;
  private final SkillCategoryMapper skillCategoryMapper;
  private final SkillVersionMapper skillVersionMapper;
  private final SkillArtifactMapper skillArtifactMapper;
  private final SkillObjectStorage storage;
  private final SkillStorageProperties storageProperties;
  private final Clock clock;

  public SkillServiceImpl(
      SkillMapper skillMapper,
      SkillCategoryMapper skillCategoryMapper,
      SkillVersionMapper skillVersionMapper,
      SkillArtifactMapper skillArtifactMapper,
      SkillObjectStorage storage,
      SkillStorageProperties storageProperties,
      Clock clock
  ) {
    this.skillMapper = skillMapper;
    this.skillCategoryMapper = skillCategoryMapper;
    this.skillVersionMapper = skillVersionMapper;
    this.skillArtifactMapper = skillArtifactMapper;
    this.storage = storage;
    this.storageProperties = storageProperties;
    this.clock = clock;
  }

  @Override
  public SkillView create(CreateSkillRequest request) {
    validateSkillCode(request.skillCode());
    String sourceType = normalizeSourceType(request.sourceType());
    SkillCategory category = requireCategory(request.categoryCode());
    if (findSkill(request.skillCode()) != null) {
      throw new BizException("SKILL_CONFLICT", "skill already exists: " + request.skillCode(), 409);
    }
    Instant now = clock.instant();
    Skill skill = new Skill(
        null,
        request.skillCode(),
        requireText(request.displayName(), "displayName"),
        requireText(request.description(), "description"),
        null,
        sourceType,
        category.getId(),
        "draft",
        null,
        null,
        now,
        now
    );
    skillMapper.insert(skill);
    return toView(skill, category);
  }

  @Override
  public SkillListView list(String sourceType, String categoryCode, String status) {
    SkillSourceType parsedSource = sourceType == null || sourceType.isBlank() ? null : SkillSourceType.fromValue(sourceType);
    SkillCategory category = categoryCode == null || categoryCode.isBlank() ? null : requireCategory(categoryCode);
    List<SkillView> skills = skillMapper.selectList(new LambdaQueryWrapper<Skill>()
            .eq(parsedSource != null, Skill::getSourceType, parsedSource == null ? null : parsedSource.value())
            .eq(category != null, Skill::getCategoryId, category == null ? null : category.getId())
            .eq(status != null && !status.isBlank(), Skill::getStatus, status)
            .orderByAsc(Skill::getSkillCode))
        .stream()
        .map(skill -> toView(skill, requireCategory(skill.getCategoryId())))
        .toList();
    return new SkillListView(skills);
  }

  @Override
  public SkillView update(String skillCode, UpdateSkillRequest request) {
    Skill skill = requireSkill(skillCode);
    if (request.displayName() != null && !request.displayName().isBlank()) {
      skill.setDisplayName(request.displayName());
    }
    if (request.description() != null && !request.description().isBlank()) {
      skill.setDescription(request.description());
    }
    if (request.sourceType() != null && !request.sourceType().isBlank()) {
      skill.setSourceType(SkillSourceType.fromValue(request.sourceType()).value());
    }
    if (request.categoryCode() != null && !request.categoryCode().isBlank()) {
      skill.setCategoryId(requireCategory(request.categoryCode()).getId());
    }
    if (request.status() != null && !request.status().isBlank()) {
      validateSkillStatus(request.status());
      skill.setStatus(request.status());
    }
    skill.setUpdatedAt(clock.instant());
    skillMapper.updateById(skill);
    return toView(skill, requireCategory(skill.getCategoryId()));
  }

  @Override
  public SkillVersionView uploadVersion(
      String skillCode,
      String versionName,
      String changeLog,
      String createdBy,
      boolean upsertDraft,
      MultipartFile file
  ) {
    Skill skill = requireSkill(skillCode);
    validateVersionName(versionName);
    byte[] bytes = readFile(file);
    SkillPackageValidator validator = new SkillPackageValidator(storageProperties.getMaxUploadBytes(), 512);
    SkillPackageValidationResult validation = validator.validate(bytes);
    SkillVersion version = findVersion(skill.getId(), versionName);
    if (version != null && "published".equals(version.getStatus())) {
      throw new BizException("SKILL_VERSION_PUBLISHED", "published skill version cannot be overwritten", 409);
    }
    if (version != null && !upsertDraft) {
      throw new BizException("SKILL_VERSION_CONFLICT", "draft skill version already exists", 409);
    }
    Instant now = clock.instant();
    if (version == null) {
      version = new SkillVersion(null, skill.getId(), versionName, null, "{}", changeLog, "draft", null, null, now, now);
      skillVersionMapper.insert(version);
    } else {
      version.setChangeLog(changeLog);
      version.setUpdatedAt(now);
      skillVersionMapper.updateById(version);
      archiveArtifacts(version.getId());
    }
    String filename = file == null || file.getOriginalFilename() == null || file.getOriginalFilename().isBlank()
        ? skillCode + "-" + versionName + ".zip"
        : file.getOriginalFilename();
    String objectKey = skillCode + "/" + versionName + "/" + validation.sha256() + ".zip";
    StoredSkillObject stored = storage.put(new PutSkillObjectCommand(
        objectKey,
        new ByteArrayInputStream(bytes),
        bytes.length,
        "application/zip",
        filename,
        validation.sha256()
    ));
    SkillArtifact artifact = new SkillArtifact(
        null,
        skill.getId(),
        version.getId(),
        "package",
        stored.provider(),
        stored.bucketName(),
        stored.objectKey(),
        stored.originalFilename(),
        stored.contentType(),
        stored.fileSize(),
        stored.sha256(),
        "active",
        createdBy,
        now
    );
    skillArtifactMapper.insert(artifact);
    return toVersionView(skill, version, artifact);
  }

  @Override
  public SkillVersionView publishVersion(String skillCode, String versionName, String publishedBy) {
    Skill skill = requireSkill(skillCode);
    SkillVersion version = requireVersion(skill.getId(), versionName);
    SkillArtifact artifact = requireActiveArtifact(version.getId());
    Instant now = clock.instant();
    version.setStatus("published");
    version.setPublishedAt(now);
    version.setPublishedBy(publishedBy);
    version.setUpdatedAt(now);
    skillVersionMapper.updateById(version);
    skill.setStatus("active");
    skill.setLatestVersionId(version.getId());
    skill.setLatestVersionName(version.getVersionName());
    skill.setContent(version.getContent());
    skill.setUpdatedAt(now);
    skillMapper.updateById(skill);
    return toVersionView(skill, version, artifact);
  }

  @Override
  public SkillVersionView archiveVersion(String skillCode, String versionName) {
    Skill skill = requireSkill(skillCode);
    SkillVersion version = requireVersion(skill.getId(), versionName);
    version.setStatus("archived");
    version.setUpdatedAt(clock.instant());
    skillVersionMapper.updateById(version);
    SkillArtifact artifact = findActiveArtifact(version.getId());
    if (artifact != null) {
      artifact.setStatus("archived");
      skillArtifactMapper.updateById(artifact);
    }
    return toVersionView(skill, version, artifact);
  }

  @Override
  public SkillCatalogView agentDialogCatalog() {
    List<SkillCatalogItemView> items = skillMapper.selectList(new LambdaQueryWrapper<Skill>()
            .eq(Skill::getStatus, "active")
            .isNotNull(Skill::getLatestVersionId)
            .orderByAsc(Skill::getSkillCode))
        .stream()
        .map(this::toCatalogItem)
        .flatMap(List::stream)
        .sorted(Comparator.comparing(SkillCatalogItemView::skillCode))
        .toList();
    return new SkillCatalogView(items);
  }

  @Override
  public SkillResolveView resolve(String skillCode, String versionName) {
    Skill skill = requireSkill(skillCode);
    SkillVersion version = versionName == null || versionName.isBlank()
        ? requireVersion(skill.getLatestVersionId())
        : requireVersion(skill.getId(), versionName);
    if (!"published".equals(version.getStatus())) {
      throw new BizException("SKILL_VERSION_NOT_FOUND", "skill version is not published", 404);
    }
    SkillArtifact artifact = requireActiveArtifact(version.getId());
    SkillCategory category = requireCategory(skill.getCategoryId());
    return new SkillResolveView(
        skill.getSkillCode(),
        skill.getDisplayName(),
        skill.getDescription(),
        skill.getSourceType(),
        toCategoryView(category),
        version.getVersionName(),
        artifact.getId(),
        artifact.getSha256(),
        "/agent-dialog/skill/artifact/" + artifact.getId() + "/download"
    );
  }

  private List<SkillCatalogItemView> toCatalogItem(Skill skill) {
    SkillVersion version = findVersion(skill.getLatestVersionId());
    if (version == null || !"published".equals(version.getStatus())) {
      return List.of();
    }
    SkillArtifact artifact = findActiveArtifact(version.getId());
    if (artifact == null) {
      return List.of();
    }
    SkillCategory category = requireCategory(skill.getCategoryId());
    return List.of(new SkillCatalogItemView(
        skill.getSkillCode(),
        skill.getDisplayName(),
        skill.getDescription(),
        skill.getSourceType(),
        toCategoryView(category),
        version.getVersionName(),
        artifact.getId(),
        artifact.getSha256(),
        skill.getUpdatedAt()
    ));
  }

  private SkillView toView(Skill skill, SkillCategory category) {
    return new SkillView(
        skill.getId(),
        skill.getSkillCode(),
        skill.getDisplayName(),
        skill.getDescription(),
        skill.getSourceType(),
        toCategoryView(category),
        skill.getStatus(),
        skill.getLatestVersionName(),
        skill.getCreatedAt(),
        skill.getUpdatedAt()
    );
  }

  private SkillVersionView toVersionView(Skill skill, SkillVersion version, SkillArtifact artifact) {
    return new SkillVersionView(
        version.getId(),
        skill.getSkillCode(),
        version.getVersionName(),
        version.getStatus(),
        artifact == null ? null : artifact.getId(),
        artifact == null ? null : artifact.getSha256(),
        version.getPublishedAt(),
        version.getCreatedAt()
    );
  }

  private SkillCategoryView toCategoryView(SkillCategory category) {
    return new SkillCategoryView(category.getCategoryCode(), category.getDisplayName());
  }

  private void validateSkillCode(String skillCode) {
    if (skillCode == null || !SKILL_CODE_PATTERN.matcher(skillCode).matches()) {
      throw new IllegalArgumentException("invalid skillCode");
    }
  }

  private String normalizeSourceType(String sourceType) {
    if (sourceType == null || sourceType.isBlank()) {
      return SkillSourceType.OFFICIAL.value();
    }
    return SkillSourceType.fromValue(sourceType).value();
  }

  private void validateVersionName(String versionName) {
    if (versionName == null || !VERSION_PATTERN.matcher(versionName).matches()) {
      throw new IllegalArgumentException("invalid versionName");
    }
  }

  private void validateSkillStatus(String status) {
    if (!List.of("draft", "active", "archived").contains(status)) {
      throw new IllegalArgumentException("invalid skill status");
    }
  }

  private String requireText(String value, String field) {
    if (value == null || value.isBlank()) {
      throw new IllegalArgumentException(field + " is required");
    }
    return value;
  }

  private Skill requireSkill(String skillCode) {
    Skill skill = findSkill(skillCode);
    if (skill == null) {
      throw new BizException("SKILL_NOT_FOUND", "skill not found: " + skillCode, 404);
    }
    return skill;
  }

  private Skill findSkill(String skillCode) {
    return skillMapper.selectOne(new LambdaQueryWrapper<Skill>().eq(Skill::getSkillCode, skillCode));
  }

  private SkillCategory requireCategory(String categoryCode) {
    SkillCategory category = skillCategoryMapper.selectOne(new LambdaQueryWrapper<SkillCategory>()
        .eq(SkillCategory::getCategoryCode, categoryCode)
        .eq(SkillCategory::getEnabled, true));
    if (category == null) {
      throw new BizException("SKILL_CATEGORY_NOT_FOUND", "skill category not found: " + categoryCode, 400);
    }
    return category;
  }

  private SkillCategory requireCategory(Long categoryId) {
    SkillCategory category = skillCategoryMapper.selectById(categoryId);
    if (category == null) {
      throw new BizException("SKILL_CATEGORY_NOT_FOUND", "skill category not found: " + categoryId, 400);
    }
    return category;
  }

  private SkillVersion requireVersion(Long versionId) {
    SkillVersion version = findVersion(versionId);
    if (version == null) {
      throw new BizException("SKILL_VERSION_NOT_FOUND", "skill version not found", 404);
    }
    return version;
  }

  private SkillVersion requireVersion(Long skillId, String versionName) {
    SkillVersion version = findVersion(skillId, versionName);
    if (version == null) {
      throw new BizException("SKILL_VERSION_NOT_FOUND", "skill version not found: " + versionName, 404);
    }
    return version;
  }

  private SkillVersion findVersion(Long versionId) {
    if (versionId == null) {
      return null;
    }
    return skillVersionMapper.selectById(versionId);
  }

  private SkillVersion findVersion(Long skillId, String versionName) {
    return skillVersionMapper.selectOne(new LambdaQueryWrapper<SkillVersion>()
        .eq(SkillVersion::getSkillId, skillId)
        .eq(SkillVersion::getVersionName, versionName));
  }

  private SkillArtifact requireActiveArtifact(Long versionId) {
    SkillArtifact artifact = findActiveArtifact(versionId);
    if (artifact == null) {
      throw new BizException("SKILL_ARTIFACT_NOT_FOUND", "skill artifact not found", 404);
    }
    return artifact;
  }

  private SkillArtifact findActiveArtifact(Long versionId) {
    return skillArtifactMapper.selectOne(new LambdaQueryWrapper<SkillArtifact>()
        .eq(SkillArtifact::getSkillVersionId, versionId)
        .eq(SkillArtifact::getStatus, "active"));
  }

  private void archiveArtifacts(Long versionId) {
    List<SkillArtifact> artifacts = skillArtifactMapper.selectList(new LambdaQueryWrapper<SkillArtifact>()
        .eq(SkillArtifact::getSkillVersionId, versionId)
        .ne(SkillArtifact::getStatus, "archived"));
    for (SkillArtifact artifact : artifacts) {
      artifact.setStatus("archived");
      skillArtifactMapper.updateById(artifact);
    }
  }

  private byte[] readFile(MultipartFile file) {
    if (file == null || file.isEmpty()) {
      throw new IllegalArgumentException("skill package file is required");
    }
    try {
      return file.getBytes();
    } catch (Exception error) {
      throw new IllegalArgumentException("failed to read skill package", error);
    }
  }
}
