import { useEffect, useState } from "react"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { Provider } from "@/lib/api/control-plane-client"

interface ProjectCreateDialogProps {
  open: boolean
  pending: boolean
  error?: string
  providerOptions?: ProjectProviderOption[]
  onOpenChange: (open: boolean) => void
  onSubmit: (input: { name: string; description: string; provider: Provider }) => void
}

export interface ProjectProviderOption {
  id: Provider
  displayName: string
  description: string
  enabled: boolean
  statusMessage?: string | null
}

const DEFAULT_PROVIDER_OPTIONS: ProjectProviderOption[] = [
  {
    id: "codex",
    displayName: "Codex",
    description: "默认开发执行",
    enabled: true,
  },
  {
    id: "claude",
    displayName: "Claude",
    description: "保留同一协议",
    enabled: true,
  },
]

export function ProjectCreateDialog({
  open,
  pending,
  error,
  providerOptions,
  onOpenChange,
  onSubmit,
}: ProjectCreateDialogProps) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [provider, setProvider] = useState<Provider>("codex")
  const options = providerOptions?.length ? providerOptions : DEFAULT_PROVIDER_OPTIONS
  const selectedProvider = options.find((option) => option.id === provider)
  const canSubmit = name.trim().length > 0 && !pending && selectedProvider?.enabled !== false

  useEffect(() => {
    if (selectedProvider?.enabled !== false) {
      return
    }
    const nextProvider = options.find((option) => option.enabled)?.id
    if (nextProvider) {
      setProvider(nextProvider)
    }
  }, [options, selectedProvider?.enabled])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>新建项目</DialogTitle>
          <DialogDescription>创建时选择 Codex 或 Claude，项目创建后 provider 不再修改。</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5"
          onSubmit={(event) => {
            event.preventDefault()
            if (!canSubmit) {
              return
            }
            onSubmit({
              name: name.trim(),
              description: description.trim(),
              provider,
            })
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="project-name">项目名称</FieldLabel>
              <Input
                id="project-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="例如：数据助手网站"
                disabled={pending}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="project-description">项目描述</FieldLabel>
              <Textarea
                id="project-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="写下项目目标，进入工作台后会交给 agent 执行。"
                disabled={pending}
              />
            </Field>
            <Field>
              <FieldLabel>执行 Agent</FieldLabel>
              <ToggleGroup
                type="single"
                value={provider}
                onValueChange={(value) => value && setProvider(value as Provider)}
                className="grid w-full grid-cols-2"
                disabled={pending}
              >
                {options.map((option) => (
                  <ToggleGroupItem
                    key={option.id}
                    value={option.id}
                    className="h-16 flex-col gap-1"
                    disabled={pending || !option.enabled}
                    aria-label={option.enabled ? option.displayName : `${option.displayName}（不可用）`}
                  >
                    <span className="text-sm font-medium">{option.displayName}</span>
                    <span className="text-xs text-muted-foreground">{option.statusMessage ?? option.description}</span>
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              <FieldDescription>provider 会作为项目元数据保存，进入工作台时由 control-plane 读取。</FieldDescription>
            </Field>
            {error ? <FieldError>{error}</FieldError> : null}
          </FieldGroup>
          <DialogFooter>
            <Button type="submit" disabled={!canSubmit}>
              {pending ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Plus data-icon="inline-start" />}
              创建项目
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
