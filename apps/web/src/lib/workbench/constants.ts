import type { ProjectType, TaskRecord } from "@/types/workbench";

export const projectTypes: Array<{ value: ProjectType; label: string }> = [
  { value: "web_app", label: "网页应用" },
  { value: "agent", label: "智能体" },
  { value: "workflow", label: "工作流" },
  { value: "skill", label: "技能" }
];

export const statusLabels: Record<TaskRecord["status"], string> = {
  pending: "待执行",
  running: "运行中",
  succeeded: "已完成",
  failed: "失败"
};

export const verificationLabels: Record<TaskRecord["verificationStatus"], string> = {
  not_run: "未验证",
  passed: "验证通过",
  failed: "验证失败"
};

export const taskBadgeVariant = (status: TaskRecord["status"]): "default" | "secondary" | "destructive" => {
  if (status === "succeeded") {
    return "default";
  }
  if (status === "failed") {
    return "destructive";
  }
  return "secondary";
};

export const verifyBadgeVariant = (status: TaskRecord["verificationStatus"]): "default" | "secondary" | "destructive" => {
  if (status === "passed") {
    return "default";
  }
  if (status === "failed") {
    return "destructive";
  }
  return "secondary";
};
