package com.vibework.controlplane.controller;

import com.vibework.controlplane.common.response.ResultData;
import com.vibework.controlplane.domain.dto.CreateSkillRequest;
import com.vibework.controlplane.domain.dto.UpdateSkillRequest;
import com.vibework.controlplane.domain.entity.SkillArtifact;
import com.vibework.controlplane.domain.vo.SkillCatalogView;
import com.vibework.controlplane.domain.vo.SkillListView;
import com.vibework.controlplane.domain.vo.SkillResolveView;
import com.vibework.controlplane.domain.vo.SkillVersionView;
import com.vibework.controlplane.domain.vo.SkillView;
import com.vibework.controlplane.mapper.SkillArtifactMapper;
import com.vibework.controlplane.service.SkillService;
import com.vibework.controlplane.storage.SkillObjectStorage;
import com.vibework.controlplane.storage.SkillObjectStream;
import java.io.InputStream;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

/**
 * Skill Center 接口，包含管理端 Skill 操作和 agent-dialog 内部拉取接口。
 */
@RestController
public class SkillController {
  private final SkillService skillService;
  private final SkillArtifactMapper skillArtifactMapper;
  private final SkillObjectStorage storage;

  public SkillController(
      SkillService skillService,
      SkillArtifactMapper skillArtifactMapper,
      SkillObjectStorage storage
  ) {
    this.skillService = skillService;
    this.skillArtifactMapper = skillArtifactMapper;
    this.storage = storage;
  }

  @PostMapping("/skill")
  public ResultData<SkillView> create(@RequestBody CreateSkillRequest request) {
    return ResultData.success(skillService.create(request));
  }

  @GetMapping("/skill")
  public ResultData<SkillListView> list(
      @RequestParam(required = false) String sourceType,
      @RequestParam(required = false) String categoryCode,
      @RequestParam(required = false) String status
  ) {
    return ResultData.success(skillService.list(sourceType, categoryCode, status));
  }

  @PutMapping("/skill/{skillCode}")
  public ResultData<SkillView> update(
      @PathVariable String skillCode,
      @RequestBody UpdateSkillRequest request
  ) {
    return ResultData.success(skillService.update(skillCode, request));
  }

  @PostMapping(value = "/skill/{skillCode}/version", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResultData<SkillVersionView> uploadVersion(
      @PathVariable String skillCode,
      @RequestParam String versionName,
      @RequestParam(required = false) String changeLog,
      @RequestParam(required = false) String createdBy,
      @RequestParam(defaultValue = "false") boolean upsertDraft,
      @RequestParam("file") MultipartFile file
  ) {
    return ResultData.success(skillService.uploadVersion(skillCode, versionName, changeLog, createdBy, upsertDraft, file));
  }

  @PutMapping(value = "/skill/{skillCode}/version/{versionName}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public ResultData<SkillVersionView> updateDraftVersion(
      @PathVariable String skillCode,
      @PathVariable String versionName,
      @RequestParam(required = false) String changeLog,
      @RequestParam(required = false) String createdBy,
      @RequestParam("file") MultipartFile file
  ) {
    return ResultData.success(skillService.uploadVersion(skillCode, versionName, changeLog, createdBy, true, file));
  }

  @PostMapping("/skill/{skillCode}/version/{versionName}/publish")
  public ResultData<SkillVersionView> publishVersion(
      @PathVariable String skillCode,
      @PathVariable String versionName,
      @RequestParam(required = false) String publishedBy
  ) {
    return ResultData.success(skillService.publishVersion(skillCode, versionName, publishedBy));
  }

  @PostMapping("/skill/{skillCode}/version/{versionName}/archive")
  public ResultData<SkillVersionView> archiveVersion(
      @PathVariable String skillCode,
      @PathVariable String versionName
  ) {
    return ResultData.success(skillService.archiveVersion(skillCode, versionName));
  }

  @GetMapping("/agent-dialog/skills")
  public ResultData<SkillCatalogView> agentDialogCatalog() {
    return ResultData.success(skillService.agentDialogCatalog());
  }

  @GetMapping("/agent-dialog/skill/{skillCode}/resolve")
  public ResultData<SkillResolveView> resolve(
      @PathVariable String skillCode,
      @RequestParam(required = false) String version
  ) {
    return ResultData.success(skillService.resolve(skillCode, version));
  }

  @GetMapping("/agent-dialog/skill/artifact/{artifactId}/download")
  public ResponseEntity<StreamingResponseBody> download(@PathVariable Long artifactId) {
    SkillArtifact artifact = skillArtifactMapper.selectById(artifactId);
    if (artifact == null || !"active".equals(artifact.getStatus())) {
      return ResponseEntity.notFound().build();
    }
    SkillObjectStream object = storage.openStream(artifact.getObjectKey());
    StreamingResponseBody body = outputStream -> {
      try (SkillObjectStream stream = object; InputStream input = stream.inputStream()) {
        input.transferTo(outputStream);
      }
    };
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(object.contentType()))
        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
            .filename(artifact.getOriginalFilename())
            .build()
            .toString())
        .body(body);
  }
}
