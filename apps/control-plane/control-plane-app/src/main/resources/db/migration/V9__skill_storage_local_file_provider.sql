ALTER TABLE vw_skill_artifacts
  DROP CONSTRAINT IF EXISTS chk_vw_skill_artifacts_provider;

ALTER TABLE vw_skill_artifacts
  ADD CONSTRAINT chk_vw_skill_artifacts_provider
  CHECK (provider IN ('aliyun_oss', 'local_file'));
