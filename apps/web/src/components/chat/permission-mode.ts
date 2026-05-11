export type PermissionModeValue = "default" | "acceptEdits" | "plan" | "bypassPermissions"

export function normalizePermissionMode(value: string | undefined | null): PermissionModeValue {
  if (value === "default" || value === "acceptEdits" || value === "plan" || value === "bypassPermissions") {
    return value
  }
  return "acceptEdits"
}

export function permissionShortLabel(value: PermissionModeValue) {
  const mapping: Record<PermissionModeValue, string> = {
    default: "修改前先询问",
    acceptEdits: "自动编辑",
    plan: "计划模式",
    bypassPermissions: "绕过权限",
  }
  return mapping[value]
}
