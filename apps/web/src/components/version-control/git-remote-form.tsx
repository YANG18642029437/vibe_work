import { useEffect, useState } from "react"
import type { GitRemoteConfig, UpdateGitRemoteConfigInput } from "@/lib/api/control-plane-client"

interface GitRemoteFormProps {
  config?: GitRemoteConfig | null
  onSave: (input: UpdateGitRemoteConfigInput) => Promise<void>
  onCancel?: () => void
}

export function GitRemoteForm({ config, onSave, onCancel }: GitRemoteFormProps) {
  const [remoteUrl, setRemoteUrl] = useState(config?.remoteUrl ?? "")
  const [remoteName, setRemoteName] = useState(config?.remoteName ?? "origin")
  const [credentialType, setCredentialType] = useState(config?.credentialType ?? "pat")
  const [username, setUsername] = useState("")
  const [credentialSecret, setCredentialSecret] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setRemoteUrl(config?.remoteUrl ?? "")
    setRemoteName(config?.remoteName ?? "origin")
    setCredentialType(config?.credentialType ?? "pat")
  }, [config])

  async function submit() {
    setSaving(true)
    try {
      await onSave({
        remoteUrl,
        remoteName: remoteName || "origin",
        credentialType,
        username: username || undefined,
        credentialSecret: credentialSecret || undefined,
      })
      setCredentialSecret("")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div>
        <h3 className="text-sm font-semibold">远程仓库</h3>
        <p className="text-xs text-muted-foreground">
          Secret 只写入 control-plane，不会在 Web 或 `.agent-state` 明文回显。
        </p>
      </div>
      <label className="block space-y-1 text-xs text-muted-foreground">
        <span>Remote URL</span>
        <input
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          value={remoteUrl}
          onChange={(event) => setRemoteUrl(event.target.value)}
          placeholder="https://github.com/example/repo.git"
        />
      </label>
      <div className="grid gap-2 md:grid-cols-2">
        <label className="block space-y-1 text-xs text-muted-foreground">
          <span>Remote name</span>
          <input
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            value={remoteName}
            onChange={(event) => setRemoteName(event.target.value)}
          />
        </label>
        <label className="block space-y-1 text-xs text-muted-foreground">
          <span>凭证类型</span>
          <select
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
            value={credentialType}
            onChange={(event) => setCredentialType(event.target.value)}
          >
            <option value="none">none</option>
            <option value="pat">pat</option>
            <option value="password">password</option>
            <option value="ssh_key">ssh_key</option>
          </select>
        </label>
      </div>
      <label className="block space-y-1 text-xs text-muted-foreground">
        <span>用户名或账号标识</span>
        <input
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder={config?.usernameHint ?? "可选"}
        />
      </label>
      <label className="block space-y-1 text-xs text-muted-foreground">
        <span>PAT / 密码 / SSH key（只写入，不回显）</span>
        <input
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
          value={credentialSecret}
          onChange={(event) => setCredentialSecret(event.target.value)}
          type="password"
          placeholder={config?.secretHint ? `已配置：${config.secretHint}` : "未配置"}
        />
      </label>
      <div className="flex items-center gap-2">
        <button
          className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
          type="button"
          disabled={saving || !remoteUrl}
          onClick={() => void submit()}
        >
          {saving ? "保存中..." : "绑定仓库"}
        </button>
        {onCancel ? (
          <button
            className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-accent"
            type="button"
            disabled={saving}
            onClick={onCancel}
          >
            取消
          </button>
        ) : null}
      </div>
    </div>
  )
}
