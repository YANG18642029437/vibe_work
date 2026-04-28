import { AppError, ensure } from "./errors.js";
import type { ProjectType, TaskStatus, VerificationStatus } from "./types.js";

const projectTypes = new Set<ProjectType>(["web_app", "mobile_app", "mini_app", "agent", "workflow", "skill"]);
const taskStatuses = new Set<TaskStatus>(["pending", "running", "succeeded", "failed"]);
const verificationStatuses = new Set<VerificationStatus>(["not_run", "passed", "failed"]);

export const parseQueryPath = (query: unknown): string => {
  if (!query || typeof query !== "object") {
    throw new AppError("INVALID_REQUEST", "query.path is required", 400);
  }
  const maybePath = (query as { path?: string }).path;
  ensure(typeof maybePath === "string" && maybePath.length > 0, "INVALID_REQUEST", "query.path is required", 400);
  return maybePath as string;
};

export const parseQueryPathWithDefault = (query: unknown, defaultPath: string): string => {
  if (!query || typeof query !== "object") {
    return defaultPath;
  }
  const maybePath = (query as { path?: unknown }).path;
  if (maybePath === undefined) {
    return defaultPath;
  }
  ensure(typeof maybePath === "string" && maybePath.length > 0, "INVALID_REQUEST", "query.path must be a non-empty string", 400);
  return maybePath as string;
};

export const parseOptionalLimit = (query: unknown): number | undefined => {
  if (!query || typeof query !== "object") {
    return undefined;
  }
  const raw = (query as { limit?: string }).limit;
  if (!raw) {
    return undefined;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
};

export const parseProjectType = (value: unknown): ProjectType => {
  ensure(
    typeof value === "string" && projectTypes.has(value as ProjectType),
    "INVALID_REQUEST",
    "type must be one of web_app, mobile_app, mini_app, agent, workflow, skill",
    400
  );
  return value as ProjectType;
};

export const parseTaskStatus = (value: unknown): TaskStatus => {
  ensure(typeof value === "string" && taskStatuses.has(value as TaskStatus), "INVALID_REQUEST", "status must be one of pending, running, succeeded, failed", 400);
  return value as TaskStatus;
};

export const parseVerificationStatus = (value: unknown): VerificationStatus => {
  ensure(
    typeof value === "string" && verificationStatuses.has(value as VerificationStatus),
    "INVALID_REQUEST",
    "verificationStatus must be one of not_run, passed, failed",
    400
  );
  return value as VerificationStatus;
};

export const parseNullableString = (value: unknown, fieldName: string): string | null => {
  ensure(value === null || typeof value === "string", "INVALID_REQUEST", `${fieldName} must be a string or null`, 400);
  return value as string | null;
};

export const parseNonEmptyString = (value: unknown, fieldName: string): string => {
  ensure(typeof value === "string" && value.length > 0, "INVALID_REQUEST", `${fieldName} must be a non-empty string`, 400);
  return value as string;
};

export const parsePositiveInteger = (value: unknown, fieldName: string): number => {
  ensure(Number.isInteger(value) && (value as number) > 0, "INVALID_REQUEST", `${fieldName} must be a positive integer`, 400);
  return value as number;
};
