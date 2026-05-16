import type { ProviderModel } from "@/lib/api/agent-dialog-client"
import type { ProjectSessionView } from "@/lib/api/control-plane-client"
import type { RuntimeModelOption } from "@/lib/agent-events/event-types"
import type { SessionRuntimeState } from "@/lib/agent-events/event-reducer"

export interface ModelOptionView {
  id: string
  label: string
  detail?: string
}

interface BuildModelOptionsInput {
  sessionView?: ProjectSessionView
  runtimeState: Pick<SessionRuntimeState, "model" | "availableModels" | "availableModelOptions">
}

export function buildModelOptions({ sessionView, runtimeState }: BuildModelOptionsInput): ModelOptionView[] {
  const structured = normalizeStructuredOptions(runtimeState.availableModelOptions)
  const fromSession = normalizeStructuredOptions(sessionAvailableModelOptions(sessionView))
  const fromStrings = normalizeStringOptions(runtimeState.availableModels)
  const fallback = normalizeStringOptions(fallbackModelIds(sessionView))
  const options = firstNonEmpty([structured, fromSession, fromStrings, fallback])
  const currentModel = runtimeState.model ?? sessionView?.runtimeDefaults.model
  if (currentModel && !options.some((model) => model.id === currentModel)) {
    return [{ id: currentModel, label: currentModel }, ...options]
  }
  return options
}

export function modelDisplayName(options: ModelOptionView[], modelId: string): string {
  return options.find((model) => model.id === modelId)?.label ?? modelId
}

function sessionAvailableModelOptions(sessionView?: ProjectSessionView): ProviderModel[] {
  const session = sessionView?.session as unknown as { availableModelOptions?: ProviderModel[] }
  return Array.isArray(session?.availableModelOptions) ? session.availableModelOptions : []
}

function normalizeStructuredOptions(options: RuntimeModelOption[] | ProviderModel[] | undefined): ModelOptionView[] {
  if (!Array.isArray(options)) {
    return []
  }
  return dedupe(
    options
      .filter((model) => typeof model.id === "string" && model.id.trim().length > 0)
      .map((model) => ({
        id: model.id.trim(),
        label: model.label?.trim() || model.id.trim(),
        ...(model.label && model.label !== model.id ? { detail: model.id } : {}),
      })),
  )
}

function normalizeStringOptions(options: string[] | undefined): ModelOptionView[] {
  if (!Array.isArray(options)) {
    return []
  }
  return dedupe(
    options
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
      .map((id) => ({ id, label: id })),
  )
}

function fallbackModelIds(sessionView?: ProjectSessionView): string[] {
  if (sessionView?.project.provider === "claude") {
    return ["default", "sonnet", "opus"]
  }
  return ["default", "gpt-5.5", "gpt-5.4", "gpt-5.4-mini"]
}

function firstNonEmpty(groups: ModelOptionView[][]): ModelOptionView[] {
  return groups.find((group) => group.length > 0) ?? []
}

function dedupe(options: ModelOptionView[]): ModelOptionView[] {
  const seen = new Set<string>()
  const result: ModelOptionView[] = []
  for (const option of options) {
    if (seen.has(option.id)) {
      continue
    }
    seen.add(option.id)
    result.push(option)
  }
  return result
}
