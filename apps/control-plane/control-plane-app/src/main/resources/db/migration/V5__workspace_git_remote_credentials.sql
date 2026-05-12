ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_url TEXT;
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_name VARCHAR(64);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_credential_ref VARCHAR(64);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_credential_type VARCHAR(32);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS git_remote_configured_at TIMESTAMPTZ;

UPDATE vw_projects
SET git_remote_name = 'origin'
WHERE git_remote_name IS NULL OR git_remote_name = '';

CREATE TABLE IF NOT EXISTS vw_git_credentials (
  credential_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  credential_type VARCHAR(32) NOT NULL,
  username VARCHAR(256),
  secret_ciphertext TEXT NOT NULL,
  secret_nonce VARCHAR(64) NOT NULL,
  key_id VARCHAR(128) NOT NULL,
  secret_hint VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vw_git_credentials_project_id
  ON vw_git_credentials(project_id);
