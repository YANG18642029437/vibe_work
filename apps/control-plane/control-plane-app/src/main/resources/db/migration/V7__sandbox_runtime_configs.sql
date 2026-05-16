CREATE TABLE IF NOT EXISTS vw_sandbox_runtime_configs (
  config_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  config_type VARCHAR(64) NOT NULL,
  config_data JSONB NOT NULL,
  restore_policy VARCHAR(64) NOT NULL,
  source VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_vw_sandbox_runtime_configs_project_type_key
  ON vw_sandbox_runtime_configs(project_id, config_type, (config_data->>'configKey'))
  WHERE status <> 'deleted';

CREATE INDEX IF NOT EXISTS idx_vw_sandbox_runtime_configs_project_id
  ON vw_sandbox_runtime_configs(project_id);

CREATE INDEX IF NOT EXISTS idx_vw_sandbox_runtime_configs_project_status
  ON vw_sandbox_runtime_configs(project_id, status);
