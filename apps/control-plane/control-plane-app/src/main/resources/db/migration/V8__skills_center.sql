CREATE TABLE IF NOT EXISTS vw_skill_categories (
  id BIGSERIAL PRIMARY KEY,
  category_code VARCHAR(64) NOT NULL UNIQUE,
  display_name VARCHAR(128) NOT NULL,
  description VARCHAR(512),
  sort_order INTEGER NOT NULL DEFAULT 0,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO vw_skill_categories (category_code, display_name, description, sort_order, enabled)
VALUES
  ('integration_service', '集成服务', '对接外部服务、平台能力、API 和数据源的 Skill', 10, TRUE),
  ('development_feature', '开发功能', '辅助代码生成、项目维护、调试和工程化开发的 Skill', 20, TRUE)
ON CONFLICT (category_code) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  enabled = EXCLUDED.enabled,
  updated_at = NOW();

CREATE TABLE IF NOT EXISTS vw_skills (
  id BIGSERIAL PRIMARY KEY,
  skill_code VARCHAR(96) NOT NULL UNIQUE,
  display_name VARCHAR(160) NOT NULL,
  description VARCHAR(512) NOT NULL,
  content TEXT,
  source_type VARCHAR(32) NOT NULL DEFAULT 'official',
  category_id BIGINT NOT NULL REFERENCES vw_skill_categories(id),
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  latest_version_id BIGINT,
  latest_version_name VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_vw_skills_source_type CHECK (source_type IN ('official', 'community')),
  CONSTRAINT chk_vw_skills_status CHECK (status IN ('draft', 'active', 'archived')),
  CONSTRAINT chk_vw_skills_code CHECK (skill_code ~ '^[a-z0-9][a-z0-9-]{1,94}[a-z0-9]$')
);

CREATE INDEX IF NOT EXISTS idx_vw_skills_category_id
  ON vw_skills(category_id);

CREATE INDEX IF NOT EXISTS idx_vw_skills_status_source
  ON vw_skills(status, source_type);

CREATE TABLE IF NOT EXISTS vw_skill_versions (
  id BIGSERIAL PRIMARY KEY,
  skill_id BIGINT NOT NULL REFERENCES vw_skills(id),
  version_name VARCHAR(64) NOT NULL,
  content TEXT,
  manifest_json TEXT,
  change_log TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  published_at TIMESTAMPTZ,
  published_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_vw_skill_versions_skill_version UNIQUE (skill_id, version_name),
  CONSTRAINT chk_vw_skill_versions_status CHECK (status IN ('draft', 'published', 'archived')),
  CONSTRAINT chk_vw_skill_versions_semver CHECK (version_name ~ '^[0-9]+\.[0-9]+\.[0-9]+(-[A-Za-z0-9.-]+)?$')
);

CREATE INDEX IF NOT EXISTS idx_vw_skill_versions_skill_status
  ON vw_skill_versions(skill_id, status);

CREATE TABLE IF NOT EXISTS vw_skill_artifacts (
  id BIGSERIAL PRIMARY KEY,
  skill_id BIGINT NOT NULL REFERENCES vw_skills(id),
  skill_version_id BIGINT NOT NULL REFERENCES vw_skill_versions(id),
  artifact_kind VARCHAR(32) NOT NULL DEFAULT 'package',
  provider VARCHAR(32) NOT NULL DEFAULT 'aliyun_oss',
  bucket_name VARCHAR(128) NOT NULL,
  object_key VARCHAR(512) NOT NULL,
  original_filename VARCHAR(255) NOT NULL,
  content_type VARCHAR(128) NOT NULL,
  file_size BIGINT NOT NULL,
  sha256 VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'uploaded',
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_vw_skill_artifacts_object UNIQUE (provider, bucket_name, object_key),
  CONSTRAINT chk_vw_skill_artifacts_kind CHECK (artifact_kind = 'package'),
  CONSTRAINT chk_vw_skill_artifacts_provider CHECK (provider = 'aliyun_oss'),
  CONSTRAINT chk_vw_skill_artifacts_status CHECK (status IN ('uploaded', 'active', 'archived')),
  CONSTRAINT chk_vw_skill_artifacts_sha CHECK (sha256 ~ '^[a-f0-9]{64}$')
);

CREATE INDEX IF NOT EXISTS idx_vw_skill_artifacts_version_status
  ON vw_skill_artifacts(skill_version_id, status);
