import { useMemo, useState } from "react"
import { Bot, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { RunProfileForm } from "./run-profile-form"
import { RunProfileStatusPanel } from "./run-profile-status-panel"
import { resolveRunProfileExternalUrl } from "./runtime-preview-targets"
import type { RunProfile, RunProfileIndex, RunProfileRuntimeState } from "@/lib/api/agent-dialog-client"

const EMPTY_PROFILES: RunProfile[] = []

interface WorkspacePreviewSettingsPanelProps {
  index?: RunProfileIndex
  runtimeState?: RunProfileRuntimeState
  agentDialogBaseUrl?: string
  previewHost?: string | null
  previewProtocol?: string
  loading?: boolean
  saving?: boolean
  starting?: boolean
  stopping?: boolean
  error?: string | null
  onRefresh?: () => void
  onSaveProfile: (profile: RunProfile) => void
  onStartProfile: (profileId: string) => void
  onStopProfile?: (profileId: string) => void
  onAskAiAnalyze: () => void
  onAskAiDiagnose: (profileId: string) => void
}

export function WorkspacePreviewSettingsPanel({
  index,
  runtimeState,
  agentDialogBaseUrl,
  previewHost,
  previewProtocol,
  loading = false,
  saving = false,
  starting = false,
  stopping = false,
  error,
  onRefresh,
  onSaveProfile,
  onStartProfile,
  onStopProfile,
  onAskAiAnalyze,
  onAskAiDiagnose,
}: WorkspacePreviewSettingsPanelProps) {
  const profiles = index?.profiles ?? EMPTY_PROFILES
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null)
  const selectedProfile = useMemo(
    () => profiles.find((profile) => profile.profileId === (selectedProfileId ?? profiles[0]?.profileId)) ?? null,
    [profiles, selectedProfileId],
  )
  const selectedState = selectedProfile ? runtimeState?.profiles[selectedProfile.profileId] : undefined
  const selectedPreviewPort = selectedProfile?.ports.find((port) => port.preview) ?? selectedProfile?.ports[0]
  const externalUrl = resolveRunProfileExternalUrl({
    internalUrl: selectedState?.url,
    port: selectedPreviewPort?.containerPort,
    agentDialogBaseUrl,
    previewHost,
    previewProtocol,
  })

  return (
    <section className="grid h-full min-h-0 grid-cols-[240px_minmax(360px,1fr)_320px] bg-card">
      <aside className="flex min-h-0 flex-col border-r bg-muted/20">
        <div className="space-y-3 border-b p-4">
          <div>
            <h2 className="text-sm font-semibold">预览设置</h2>
            <p className="mt-1 text-xs text-muted-foreground">由 vibe-work-workspace-preview 生成并监管</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="secondary" onClick={onAskAiAnalyze}>
              <Bot data-icon="inline-start" />
              AI 分析
            </Button>
            <Button type="button" size="icon" variant="outline" aria-label="刷新 Run Profiles" onClick={onRefresh}>
              <RefreshCw className={loading ? "animate-spin" : undefined} />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {profiles.length === 0 ? (
            <div className="rounded-lg border border-dashed p-4 text-xs leading-5 text-muted-foreground">
              当前还没有 Run Profile。请先让 AI 分析项目并生成启动配置。
            </div>
          ) : (
            <div className="space-y-2">
              {profiles.map((profile) => {
                const active = selectedProfile?.profileId === profile.profileId
                const status = runtimeState?.profiles[profile.profileId]?.status ?? "idle"
                return (
                  <button
                    key={profile.profileId}
                    type="button"
                    className={`w-full rounded-lg border p-3 text-left transition ${active ? "border-primary bg-background" : "bg-background/60 hover:bg-background"}`}
                    onClick={() => setSelectedProfileId(profile.profileId)}
                  >
                    <span className="block truncate text-sm font-medium">{profile.name}</span>
                    <span className="mt-1 block truncate text-xs text-muted-foreground">{profile.cwd}</span>
                    <span className="mt-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                      {profile.type} · {status}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="border-t p-3">
          <Button type="button" variant="outline" className="w-full" disabled>
            <Plus data-icon="inline-start" />
            添加自定义 Profile
          </Button>
        </div>
      </aside>

      <div className="min-h-0">
        {error ? <div className="border-b px-4 py-2 text-xs text-destructive">{error}</div> : null}
        {selectedProfile ? (
          <RunProfileForm
            key={`${selectedProfile.profileId}:${index?.updatedAt ?? ""}`}
            profile={selectedProfile}
            saving={saving}
            onSaveProfile={onSaveProfile}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            选择一个 Run Profile，或让 AI 生成启动配置
          </div>
        )}
      </div>

      {selectedProfile ? (
        <RunProfileStatusPanel
          profile={selectedProfile}
          state={selectedState}
          externalUrl={externalUrl}
          starting={starting}
          stopping={stopping}
          onStartProfile={onStartProfile}
          onStopProfile={onStopProfile}
          onAskAiDiagnose={onAskAiDiagnose}
        />
      ) : (
        <aside className="border-l bg-muted/20 p-4 text-sm text-muted-foreground">暂无运行状态</aside>
      )}
    </section>
  )
}
