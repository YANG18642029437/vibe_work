-- 目标：统一到 control-plane 当前运行期所需的最小表结构。
-- 兼容场景：
-- 1) 历史库（已存在 V1~V3，且列/约束来自旧实现）
-- 2) 全新空库（仅有本文件，可直接建表）

CREATE TABLE IF NOT EXISTS vw_projects (
  project_id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(128) NOT NULL,
  description TEXT,
  provider VARCHAR(32) NOT NULL,
  runner_mode VARCHAR(64) NOT NULL,
  workspace_key VARCHAR(128) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS provider VARCHAR(32);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS runner_mode VARCHAR(64);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS workspace_key VARCHAR(128);
ALTER TABLE vw_projects ADD COLUMN IF NOT EXISTS status VARCHAR(32);

UPDATE vw_projects
SET provider = 'codex'
WHERE provider IS NULL OR provider = '';

UPDATE vw_projects
SET runner_mode = 'codex_app_server'
WHERE runner_mode IS NULL OR runner_mode = '';

UPDATE vw_projects
SET workspace_key = 'ws_' || SUBSTRING(MD5(project_id), 1, 12)
WHERE workspace_key IS NULL OR workspace_key = '';

UPDATE vw_projects
SET status = 'active'
WHERE status IS NULL OR status = '';

ALTER TABLE vw_projects ALTER COLUMN provider SET NOT NULL;
ALTER TABLE vw_projects ALTER COLUMN runner_mode SET NOT NULL;
ALTER TABLE vw_projects ALTER COLUMN workspace_key SET NOT NULL;
ALTER TABLE vw_projects ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_projects' AND column_name = 'type'
  ) THEN
    EXECUTE 'ALTER TABLE vw_projects ALTER COLUMN type DROP NOT NULL';
    EXECUTE 'ALTER TABLE vw_projects ALTER COLUMN type SET DEFAULT ''web_app''';
    EXECUTE 'UPDATE vw_projects SET type = ''web_app'' WHERE type IS NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_projects' AND column_name = 'prompt'
  ) THEN
    EXECUTE 'ALTER TABLE vw_projects ALTER COLUMN prompt DROP NOT NULL';
    EXECUTE 'ALTER TABLE vw_projects ALTER COLUMN prompt SET DEFAULT ''''';
    EXECUTE 'UPDATE vw_projects SET prompt = '''' WHERE prompt IS NULL';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS vw_agent_sessions (
  agent_session_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL UNIQUE,
  provider VARCHAR(32) NOT NULL,
  runner_mode VARCHAR(64) NOT NULL,
  agent_dialog_session_id VARCHAR(128),
  external_session_id VARCHAR(256),
  session_status VARCHAR(32) NOT NULL,
  last_error TEXT,
  last_active_at TIMESTAMPTZ,
  active_browser_client_id VARCHAR(128),
  browser_connected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS agent_dialog_session_id VARCHAR(128);
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS external_session_id VARCHAR(256);
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS session_status VARCHAR(32);
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS last_error TEXT;
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS active_browser_client_id VARCHAR(128);
ALTER TABLE vw_agent_sessions ADD COLUMN IF NOT EXISTS browser_connected_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'vw_agent_sessions'
      AND column_name = 'bridge_session_id'
  ) THEN
    EXECUTE 'UPDATE vw_agent_sessions
             SET agent_dialog_session_id = bridge_session_id
             WHERE agent_dialog_session_id IS NULL';
  END IF;
END
$$;

UPDATE vw_agent_sessions
SET session_status = 'creating'
WHERE session_status IS NULL OR session_status = '';

ALTER TABLE vw_agent_sessions ALTER COLUMN session_status SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'bridge_session_id'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN bridge_session_id DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'bridge_base_url'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN bridge_base_url DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'bridge_port'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN bridge_port DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'workspace_path'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN workspace_path DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'sandbox_status'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN sandbox_status DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'last_active_at'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN last_active_at DROP NOT NULL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vw_agent_sessions' AND column_name = 'env_fingerprint'
  ) THEN
    EXECUTE 'ALTER TABLE vw_agent_sessions ALTER COLUMN env_fingerprint DROP NOT NULL';
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS vw_sandbox_bindings (
  binding_id VARCHAR(64) PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL UNIQUE,
  agent_session_id VARCHAR(64) NOT NULL,
  opensandbox_id VARCHAR(128),
  agent_dialog_base_url TEXT,
  workspace_path TEXT NOT NULL,
  sandbox_status VARCHAR(32) NOT NULL,
  expires_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
