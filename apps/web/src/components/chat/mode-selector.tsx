import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

export type PermissionModeValue = "default" | "acceptEdits" | "plan" | "bypassPermissions"

interface ModeSelectorProps {
  value: PermissionModeValue
  disabled?: boolean
  onModeChange: (value: PermissionModeValue) => void
}

export function ModeSelector({ value, disabled = false, onModeChange }: ModeSelectorProps) {
  return (
    <Select value={value} onValueChange={(next) => onModeChange(normalizePermissionMode(next))} disabled={disabled}>
      <SelectTrigger aria-label="权限模式快捷切换" size="sm" className="max-w-44">
        <SelectValue>{permissionShortLabel(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="default">修改前先询问</SelectItem>
          <SelectItem value="acceptEdits">Edit automatically</SelectItem>
          <SelectItem value="plan">计划模式</SelectItem>
          <SelectItem value="bypassPermissions">绕过权限</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

export function normalizePermissionMode(value: string | undefined | null): PermissionModeValue {
  if (value === "default" || value === "acceptEdits" || value === "plan" || value === "bypassPermissions") {
    return value
  }
  return "acceptEdits"
}

export function permissionShortLabel(value: PermissionModeValue) {
  const mapping: Record<PermissionModeValue, string> = {
    default: "修改前先询问",
    acceptEdits: "Edit automatically",
    plan: "计划模式",
    bypassPermissions: "绕过权限",
  }
  return mapping[value]
}
