import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { normalizePermissionMode, permissionShortLabel, type PermissionModeValue } from "./permission-mode"

interface ModeSelectorProps {
  value: PermissionModeValue
  disabled?: boolean
  onModeChange: (value: PermissionModeValue) => void
}

export function ModeSelector({ value, disabled = false, onModeChange }: ModeSelectorProps) {
  return (
    <Select value={value} onValueChange={(next) => onModeChange(normalizePermissionMode(next))} disabled={disabled}>
      <SelectTrigger aria-label="权限模式快捷切换" size="sm" className="min-w-0 max-w-36">
        <SelectValue>{permissionShortLabel(value)}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="default">修改前先询问</SelectItem>
          <SelectItem value="acceptEdits">自动编辑</SelectItem>
          <SelectItem value="plan">计划模式</SelectItem>
          <SelectItem value="bypassPermissions">绕过权限</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
