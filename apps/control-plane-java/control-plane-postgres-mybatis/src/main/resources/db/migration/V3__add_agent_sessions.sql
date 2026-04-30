CREATE TABLE IF NOT EXISTS vw_agent_sessions (
  agent_session_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  runner_mode VARCHAR(64) NOT NULL,
  sandbox_id VARCHAR(128) NULL,
  bridge_session_id VARCHAR(128) NOT NULL,
  bridge_base_url TEXT NOT NULL,
  bridge_port INTEGER NOT NULL,
  workspace_path TEXT NOT NULL,
  external_session_id VARCHAR(255) NULL,
  sandbox_status VARCHAR(32) NOT NULL,
  session_status VARCHAR(32) NOT NULL,
  expires_at TIMESTAMPTZ NULL,
  last_active_at TIMESTAMPTZ NOT NULL,
  env_fingerprint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_vw_agent_sessions_project FOREIGN KEY (project_id) REFERENCES vw_projects(project_id)
);

CREATE INDEX IF NOT EXISTS idx_vw_agent_sessions_project_created_at
  ON vw_agent_sessions(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_vw_agent_sessions_updated_at
  ON vw_agent_sessions(updated_at DESC);
