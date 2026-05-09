create table if not exists vw_projects (
  project_id varchar(64) primary key,
  name varchar(128) not null,
  description clob,
  provider varchar(32) not null,
  runner_mode varchar(64) not null,
  workspace_key varchar(128) not null,
  status varchar(32) not null,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);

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
  sandbox_status varchar(32) not null,
  expires_at timestamp with time zone,
  last_error clob,
  created_at timestamp with time zone not null,
  updated_at timestamp with time zone not null
);
