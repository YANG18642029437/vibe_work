create table if not exists vw_projects (
  project_id varchar(64) primary key,
  name varchar(128) not null,
  description clob,
  provider varchar(32) not null,
  runner_mode varchar(64) not null,
  workspace_key varchar(128) not null,
  status varchar(32) not null,
  git_remote_url clob,
  git_remote_name varchar(64),
  git_credential_ref varchar(64),
  git_credential_type varchar(32),
  git_remote_configured_at timestamp with time zone,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);

create table if not exists vw_git_credentials (
  credential_id varchar(64) primary key,
  project_id varchar(64) not null,
  credential_type varchar(32) not null,
  username varchar(256),
  secret_ciphertext clob not null,
  secret_nonce varchar(64) not null,
  key_id varchar(128) not null,
  secret_hint varchar(128),
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);

create table if not exists vw_sandbox_runtime_configs (
  config_id varchar(64) primary key,
  project_id varchar(64) not null,
  config_type varchar(64) not null,
  config_data jsonb not null,
  restore_policy varchar(64) not null,
  source varchar(32) not null,
  status varchar(32) not null,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);

create index if not exists idx_vw_sandbox_runtime_configs_project_id
  on vw_sandbox_runtime_configs(project_id);

create index if not exists idx_vw_sandbox_runtime_configs_project_status
  on vw_sandbox_runtime_configs(project_id, status);

create table if not exists vw_agent_sessions (
  agent_session_id varchar(64) primary key,
  project_id varchar(64) not null unique,
  provider varchar(32) not null,
  runner_mode varchar(64) not null,
  agent_dialog_session_id varchar(128),
  external_session_id varchar(256),
  session_status varchar(32) not null,
  last_error clob,
  last_active_at timestamp with time zone,
  active_browser_client_id varchar(128),
  browser_connected_at timestamp with time zone,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);

create table if not exists vw_sandbox_bindings (
  binding_id varchar(64) primary key,
  project_id varchar(64) not null unique,
  agent_session_id varchar(64) not null,
  opensandbox_id varchar(128),
  agent_dialog_base_url clob,
  workspace_path clob not null,
  persistent_storage_kind varchar(32),
  persistent_storage_key clob,
  sandbox_status varchar(32) not null,
  expires_at timestamp with time zone,
  last_error clob,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);
