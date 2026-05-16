import { useEffect, useMemo, useState } from "react"
import { Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { RunProfile } from "@/lib/api/agent-dialog-client"

interface RunProfileFormProps {
  profile: RunProfile
  saving?: boolean
  onSaveProfile: (profile: RunProfile) => void
}

export function RunProfileForm({ profile, saving = false, onSaveProfile }: RunProfileFormProps) {
  const [draft, setDraft] = useState(profile)
  useEffect(() => {
    setDraft(profile)
  }, [profile])

  const firstPort = draft.ports[0]
  const systemPackages = useMemo(
    () => draft.runtimeRequirements?.systemPackages?.join(", ") ?? "",
    [draft.runtimeRequirements?.systemPackages],
  )

  function update<K extends keyof RunProfile>(key: K, value: RunProfile[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }

  return (
    <form
      className="min-h-0 space-y-4 overflow-auto p-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSaveProfile(draft)
      }}
    >
      <section className="space-y-3">
        <PanelTitle title="基础信息" />
        <div className="grid gap-3 md:grid-cols-2">
          <LabeledInput label="名称" value={draft.name} onChange={(value) => update("name", value)} />
          <LabeledInput label="工作目录" value={draft.cwd} onChange={(value) => update("cwd", value)} />
          <LabeledInput label="类型" value={draft.type} onChange={(value) => update("type", value as RunProfile["type"])} />
          <LabeledInput
            label="运行模式"
            value={draft.runMode}
            onChange={(value) => update("runMode", value as RunProfile["runMode"])}
          />
        </div>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">说明</span>
          <Textarea
            value={draft.description ?? ""}
            onChange={(event) => update("description", event.target.value)}
            className="min-h-16"
          />
        </label>
      </section>

      <section className="space-y-3">
        <PanelTitle title="运行环境" />
        <div className="grid gap-3 md:grid-cols-3">
          <LabeledInput
            label="Node"
            value={draft.runtimeRequirements?.node ?? ""}
            onChange={(value) =>
              update("runtimeRequirements", { ...draft.runtimeRequirements, node: value || null })
            }
          />
          <LabeledInput
            label="包管理器"
            value={draft.runtimeRequirements?.packageManager ?? ""}
            onChange={(value) =>
              update("runtimeRequirements", { ...draft.runtimeRequirements, packageManager: value || null })
            }
          />
          <LabeledInput
            label="系统依赖"
            value={systemPackages}
            onChange={(value) =>
              update("runtimeRequirements", {
                ...draft.runtimeRequirements,
                systemPackages: value.split(",").map((item) => item.trim()).filter(Boolean),
              })
            }
          />
        </div>
      </section>

      <section className="space-y-3">
        <PanelTitle title="命令" />
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">安装命令</span>
          <Textarea value={draft.installCommand ?? ""} onChange={(event) => update("installCommand", event.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">构建命令</span>
          <Textarea value={draft.buildCommand ?? ""} onChange={(event) => update("buildCommand", event.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">启动命令</span>
          <Textarea value={draft.startCommand} onChange={(event) => update("startCommand", event.target.value)} />
        </label>
      </section>

      <section className="space-y-3">
        <PanelTitle title="端口与健康检查" />
        <div className="grid gap-3 md:grid-cols-3">
          <LabeledInput
            label="端口"
            value={String(firstPort?.containerPort ?? "")}
            onChange={(value) =>
              update("ports", [
                {
                  containerPort: Number(value) || 0,
                  protocol: firstPort?.protocol ?? "http",
                  preview: firstPort?.preview ?? true,
                  path: firstPort?.path ?? "/",
                },
              ])
            }
          />
          <LabeledInput
            label="协议"
            value={firstPort?.protocol ?? "http"}
            onChange={(value) =>
              update("ports", [{ containerPort: firstPort?.containerPort ?? 3000, protocol: value, preview: true, path: firstPort?.path ?? "/" }])
            }
          />
          <LabeledInput
            label="健康检查"
            value={draft.healthCheck.url ?? draft.healthCheck.command ?? ""}
            onChange={(value) => update("healthCheck", { ...draft.healthCheck, url: value })}
          />
        </div>
      </section>

      <section className="space-y-3">
        <PanelTitle title="监管策略" />
        <div className="grid gap-3 md:grid-cols-3">
          <LabeledInput
            label="自动重启"
            value={draft.autoRestart ? "true" : "false"}
            onChange={(value) => update("autoRestart", value === "true")}
          />
          <LabeledInput
            label="监听变更"
            value={draft.watchChanges ? "true" : "false"}
            onChange={(value) => update("watchChanges", value === "true")}
          />
          <LabeledInput
            label="AI 修复策略"
            value={draft.aiRepairPolicy ?? "code_and_config"}
            onChange={(value) => update("aiRepairPolicy", value)}
          />
        </div>
      </section>

      <div className="sticky bottom-0 flex justify-end border-t bg-card/95 pt-3">
        <Button type="submit" disabled={saving} aria-label="保存 Profile">
          <Save data-icon="inline-start" />
          保存 Profile
        </Button>
      </div>
    </form>
  )
}

function LabeledInput(props: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{props.label}</span>
      <Input value={props.value} onChange={(event) => props.onChange(event.target.value)} />
    </label>
  )
}

function PanelTitle({ title }: { title: string }) {
  return <h3 className="text-sm font-semibold">{title}</h3>
}
