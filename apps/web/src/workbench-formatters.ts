export const formatLogs = (logs: unknown): string => {
  if (logs === null || logs === undefined) {
    return "";
  }
  if (typeof logs === "string") {
    return logs;
  }
  return JSON.stringify(logs, null, 2);
};

export const formatNullableText = (value: string | null): string => value ?? "未设置";
