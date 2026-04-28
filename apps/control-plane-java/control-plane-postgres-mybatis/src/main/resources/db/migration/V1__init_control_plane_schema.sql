CREATE TABLE IF NOT EXISTS vw_projects (
  id BIGSERIAL PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  type VARCHAR(32) NOT NULL,
  prompt TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS vw_tasks (
  id BIGSERIAL PRIMARY KEY,
  task_id VARCHAR(64) NOT NULL UNIQUE,
  project_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  status VARCHAR(32) NOT NULL,
  prompt TEXT NOT NULL,
  plan_path TEXT NULL,
  summary_path TEXT NULL,
  sandbox_id VARCHAR(64) NULL,
  verification_status VARCHAR(32) NOT NULL,
  commit_hash VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_vw_tasks_project FOREIGN KEY (project_id) REFERENCES vw_projects(project_id)
);

CREATE TABLE IF NOT EXISTS vw_sandboxes (
  sandbox_id VARCHAR(64) PRIMARY KEY,
  pod_name VARCHAR(128) NOT NULL,
  service_name VARCHAR(128) NOT NULL,
  namespace VARCHAR(128) NOT NULL,
  image VARCHAR(255) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  ttl_seconds INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS vw_deployments (
  id BIGSERIAL PRIMARY KEY,
  deployment_id VARCHAR(64) NOT NULL UNIQUE,
  task_id VARCHAR(64) NOT NULL,
  sandbox_id VARCHAR(64) NOT NULL,
  target VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  message TEXT NOT NULL,
  logs_json TEXT NOT NULL,
  preview_path VARCHAR(255) NOT NULL,
  task_status VARCHAR(32) NOT NULL,
  verification_status VARCHAR(32) NOT NULL,
  plan_path TEXT NULL,
  summary_path TEXT NULL,
  commit_hash VARCHAR(255) NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_vw_deployments_task FOREIGN KEY (task_id) REFERENCES vw_tasks(task_id)
);

CREATE TABLE IF NOT EXISTS vw_task_conversations (
  id BIGSERIAL PRIMARY KEY,
  message_id VARCHAR(64) NOT NULL UNIQUE,
  task_id VARCHAR(64) NOT NULL,
  role VARCHAR(32) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT fk_vw_conversations_task FOREIGN KEY (task_id) REFERENCES vw_tasks(task_id)
);

CREATE INDEX IF NOT EXISTS idx_vw_tasks_project_id ON vw_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_vw_tasks_updated_at ON vw_tasks(updated_at);
CREATE INDEX IF NOT EXISTS idx_vw_deployments_task_created_at ON vw_deployments(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vw_conversations_task_created_at ON vw_task_conversations(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vw_sandboxes_created_at ON vw_sandboxes(created_at);
