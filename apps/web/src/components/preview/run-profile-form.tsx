import { useState } from "react"
import { Plus, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { RunProfile } from "@/lib/api/agent-dialog-client"

interface RunProfileFormProps {
  profile: RunProfile
  saving?: boolean
  onSaveProfile: (profile: RunProfile) => void | Promise<void>
}

const PROFILE_TYPES: RunProfile["type"][] = ["frontend", "backend", "docs", "worker", "database", "custom"]
const RUN_MODES: RunProfile["runMode"][] = ["manual", "long_running"]
const PROTOCOLS = ["http", "https", "tcp"]
const AI_REPAIR_POLICIES = ["profile_only", "config_only", "code_and_config", "ask_each_change"]

export function RunProfileForm({ profile, saving = false, onSaveProfile }: RunProfileFormProps) {
  const [draft, setDraft] = useState(profile)

  const firstPort = draft.ports[0]
  const envRows = draft.env ?? []

  function update<K extends keyof RunProfile>(key: K, value: RunProfile[K]) {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }

  function updateEnv(index: number, patch: Partial<NonNullable<RunProfile["env"]>[number]>) {
    const next = envRows.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch, source: row.source ?? "user" } : row))
    update("env", next)
  }

  function addEnv(name = "") {
    update("env", [...envRows, { name, value: "", secret: false, source: "user" }])
  }

  function cleanProfileForSave(): RunProfile {
    return {
      ...draft,
      env: envRows
        .map((row) => ({ ...row, name: row.name.trim(), value: row.value ?? "" }))
        .filter((row) => row.name.length > 0),
    }
  }

  return (
    <form
      className="h-full min-h-0 space-y-4 overflow-y-auto p-4 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSaveProfile(cleanProfileForSave())
      }}
    >
      <section className="space-y-3">
        <PanelTitle title="基础信息" />
        <div className="grid gap-3 md:grid-cols-2">
          <LabeledInput label="名称" value={draft.name} onChange={(value) => update("name", value)} />
          <LabeledInput label="工作目录" value={draft.cwd} onChange={(value) => update("cwd", value)} />
          <ReadonlyField label="Profile ID" value={draft.profileId} />
          <LabeledSelect
            label="类型"
            value={draft.type}
            options={PROFILE_TYPES}
            onChange={(value) => update("type", value as RunProfile["type"])}
          />
          <LabeledSelect
            label="运行模式"
            value={draft.runMode}
            options={RUN_MODES}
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
        <div className="flex items-center justify-between gap-3">
          <PanelTitle title="运行环境变量" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => addEnv()}>
              <Plus data-icon="inline-start" />
              添加变量
            </Button>
          </div>
        </div>
        {envRows.length > 0 ? (
          <div className="space-y-2">
            {envRows.map((row, index) => (
            <div key={index} className="grid gap-2 md:grid-cols-[1fr_1.6fr_auto_auto]">
              <LabeledInput
                label={`环境变量名 ${index + 1}`}
                value={row.name}
                onChange={(value) => updateEnv(index, { name: value })}
              />
              <LabeledInput
                label={`环境变量值 ${index + 1}`}
                value={row.value ?? ""}
                onChange={(value) => updateEnv(index, { value })}
              />
              <LabeledSelect
                label={`敏感变量 ${index + 1}`}
                value={row.secret ? "true" : "false"}
                options={["false", "true"]}
                labels={{ false: "否", true: "是" }}
                onChange={(value) => updateEnv(index, { secret: value === "true" })}
              />
              <label className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={`删除环境变量 ${index + 1}`}
                  onClick={() => update("env", envRows.filter((_, rowIndex) => rowIndex !== index))}
                >
                  <Trash2 />
                </Button>
              </label>
            </div>
            ))}
          </div>
        ) : null}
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
          <LabeledSelect
            label="协议"
            value={firstPort?.protocol ?? "http"}
            options={PROTOCOLS}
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
          <LabeledSelect
            label="自动重启"
            value={draft.autoRestart ? "true" : "false"}
            options={["false", "true"]}
            labels={{ false: "false", true: "true" }}
            onChange={(value) => update("autoRestart", value === "true")}
          />
          <LabeledSelect
            label="监听变更"
            value={draft.watchChanges ? "true" : "false"}
            options={["false", "true"]}
            labels={{ false: "false", true: "true" }}
            onChange={(value) => update("watchChanges", value === "true")}
          />
          <LabeledSelect
            label="AI 修复策略"
            value={draft.aiRepairPolicy ?? "code_and_config"}
            options={AI_REPAIR_POLICIES}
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

function LabeledSelect(props: {
  label: string
  value: string
  options: string[]
  labels?: Record<string, string>
  onChange: (value: string) => void
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{props.label}</span>
      <select
        aria-label={props.label}
        className="h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      >
        {props.options.map((option) => (
          <option key={option} value={option}>
            {props.labels?.[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  )
}

function ReadonlyField(props: { label: string; value: string }) {
  return (
    <div className="block space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{props.label}</span>
      <div className="border-input bg-muted/30 flex h-10 items-center rounded-md border px-3 font-mono text-sm text-muted-foreground">
        {props.value}
      </div>
    </div>
  )
}

function PanelTitle({ title }: { title: string }) {
  return <h3 className="text-sm font-semibold">{title}</h3>
}
