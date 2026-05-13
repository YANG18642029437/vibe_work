ALTER TABLE vw_sandbox_bindings ADD COLUMN IF NOT EXISTS persistent_storage_kind VARCHAR(32);
ALTER TABLE vw_sandbox_bindings ADD COLUMN IF NOT EXISTS persistent_storage_key TEXT;

UPDATE vw_sandbox_bindings
SET persistent_storage_kind = 'local_path',
    persistent_storage_key = workspace_path
WHERE (persistent_storage_kind IS NULL OR persistent_storage_kind = '')
  AND (persistent_storage_key IS NULL OR persistent_storage_key = '')
  AND workspace_path LIKE '/tmp/%';
