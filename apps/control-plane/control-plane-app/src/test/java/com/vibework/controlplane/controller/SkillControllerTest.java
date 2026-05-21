package com.vibework.controlplane.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vibework.controlplane.domain.entity.Skill;
import com.vibework.controlplane.domain.entity.SkillArtifact;
import com.vibework.controlplane.domain.entity.SkillVersion;
import com.vibework.controlplane.mapper.SkillArtifactMapper;
import com.vibework.controlplane.mapper.SkillMapper;
import com.vibework.controlplane.mapper.SkillVersionMapper;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
    "spring.datasource.url=jdbc:h2:mem:skill-controller-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=true",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.flyway.enabled=false",
    "spring.sql.init.mode=always",
    "vibe-work.cli.download-base-url=https://cdn.test.local/vibe-work-cli/0.1.3"
})
class SkillControllerTest {
  private static final String SHA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

  @Autowired
  private MockMvc mockMvc;

  @Autowired
  private SkillMapper skillMapper;

  @Autowired
  private SkillVersionMapper skillVersionMapper;

  @Autowired
  private SkillArtifactMapper skillArtifactMapper;

  @Test
  void createsSkillWithSourceAndCategory() throws Exception {
    mockMvc.perform(post("/skill")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "skillCode": "project-memory-manager",
                  "displayName": "Project Memory Manager",
                  "description": "维护项目记忆文档的官方 Skill",
                  "sourceType": "official",
                  "categoryCode": "development_feature"
                }
                """))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.skillCode").value("project-memory-manager"))
        .andExpect(jsonPath("$.data.sourceType").value("official"))
        .andExpect(jsonPath("$.data.category.categoryCode").value("development_feature"));
  }

  @Test
  void rejectsInvalidSourceType() throws Exception {
    mockMvc.perform(post("/skill")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "skillCode": "bad-source-skill",
                  "displayName": "Bad",
                  "description": "bad",
                  "sourceType": "partner",
                  "categoryCode": "development_feature"
                }
                """))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.expandData.errorCode").value("BAD_REQUEST"));
  }

  @Test
  void rejectsUnknownCategory() throws Exception {
    mockMvc.perform(post("/skill")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {
                  "skillCode": "unknown-category-skill",
                  "displayName": "Bad",
                  "description": "bad",
                  "sourceType": "official",
                  "categoryCode": "missing"
                }
                """))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.expandData.errorCode").value("SKILL_CATEGORY_NOT_FOUND"));
  }

  @Test
  void returnsAgentDialogCatalogForPublishedActiveSkills() throws Exception {
    SkillFixture fixture = insertPublishedSkill("catalog-skill", "Catalog Skill");

    mockMvc.perform(get("/agent-dialog/skills"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.skills[0].skillCode").value("catalog-skill"))
        .andExpect(jsonPath("$.data.skills[0].displayName").value("Catalog Skill"))
        .andExpect(jsonPath("$.data.skills[0].sourceType").value("official"))
        .andExpect(jsonPath("$.data.skills[0].category.categoryCode").value("development_feature"))
        .andExpect(jsonPath("$.data.skills[0].latestVersionName").value("0.1.0"))
        .andExpect(jsonPath("$.data.skills[0].artifactId").value(fixture.artifactId().intValue()))
        .andExpect(jsonPath("$.data.skills[0].sha256").value(SHA));
  }

  @Test
  void returnsLocalIntranetCliDownloadsFromBaseUrl() throws Exception {
    mockMvc.perform(get("/agent-dialog/local-intranet/config"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.cliDownloads.downloadBaseUrl").value("https://cdn.test.local/vibe-work-cli/0.1.3"))
        .andExpect(jsonPath("$.data.cliDownloads.downloads[0].platform").value("darwin-arm64"))
        .andExpect(jsonPath("$.data.cliDownloads.downloads[0].url")
            .value("https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-darwin-arm64"))
        .andExpect(jsonPath("$.data.cliDownloads.downloads[4].platform").value("windows-amd64"))
        .andExpect(jsonPath("$.data.cliDownloads.downloads[4].url")
            .value("https://cdn.test.local/vibe-work-cli/0.1.3/vibe-work-windows-amd64.exe"));
  }

  @Test
  void resolvesLatestPublishedArtifact() throws Exception {
    SkillFixture fixture = insertPublishedSkill("resolve-skill", "Resolve Skill");

    mockMvc.perform(get("/agent-dialog/skill/resolve-skill/resolve"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.data.skillCode").value("resolve-skill"))
        .andExpect(jsonPath("$.data.versionName").value("0.1.0"))
        .andExpect(jsonPath("$.data.artifactId").value(fixture.artifactId().intValue()))
        .andExpect(jsonPath("$.data.sha256").value(SHA))
        .andExpect(jsonPath("$.data.downloadUrl").value("/agent-dialog/skill/artifact/" + fixture.artifactId() + "/download"));
  }

  private SkillFixture insertPublishedSkill(String skillCode, String displayName) {
    Instant now = Instant.now();
    Skill skill = new Skill(
        null,
        skillCode,
        displayName,
        "description",
        "# " + displayName,
        "official",
        2L,
        "active",
        null,
        "0.1.0",
        now,
        now
    );
    skillMapper.insert(skill);

    SkillVersion version = new SkillVersion(
        null,
        skill.getId(),
        "0.1.0",
        "# " + displayName,
        "{}",
        "initial",
        "published",
        now,
        "test",
        now,
        now
    );
    skillVersionMapper.insert(version);
    skill.setLatestVersionId(version.getId());
    skillMapper.updateById(skill);

    SkillArtifact artifact = new SkillArtifact(
        null,
        skill.getId(),
        version.getId(),
        "package",
        "aliyun_oss",
        "skill-bucket",
        "vibe-work/skills/" + skillCode + "/0.1.0.zip",
        skillCode + ".zip",
        "application/zip",
        128L,
        SHA,
        "active",
        "test",
        now
    );
    skillArtifactMapper.insert(artifact);
    return new SkillFixture(skill.getId(), version.getId(), artifact.getId());
  }

  private record SkillFixture(Long skillId, Long versionId, Long artifactId) {
  }
}
