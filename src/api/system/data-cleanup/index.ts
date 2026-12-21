import request from "@/config/axios";

export type DataCleanupResourceType = "psd_set" | "publish_task";

export interface DataCleanupPolicyItem {
  resourceType: DataCleanupResourceType;
  label: string;
  description: string;
  safetyNote: string;
  enabled: boolean;
  cleanCompleted: boolean;
  completedRetentionDays: number;
  cleanFailed: boolean;
  failedRetentionDays: number;
  lastRunAt: string | null;
  lastDeletedCount: number;
  lastCosDeletedCount: number;
  lastError: string | null;
  stats: {
    completed: number;
    failed: number;
    active: number;
    total: number;
  };
}

export interface DataCleanupPoliciesResponse {
  list: DataCleanupPolicyItem[];
  scheduleHint: string;
}

export interface UpsertDataCleanupPolicyPayload {
  resourceType: DataCleanupResourceType;
  enabled: boolean;
  cleanCompleted: boolean;
  completedRetentionDays: number;
  cleanFailed: boolean;
  failedRetentionDays: number;
}

export interface RunDataCleanupPayload {
  resourceType: DataCleanupResourceType;
  cleanCompleted?: boolean;
  completedRetentionDays?: number;
  cleanFailed?: boolean;
  failedRetentionDays?: number;
}

export interface DataCleanupExecutionResult {
  resourceType: DataCleanupResourceType;
  dryRun: boolean;
  willDeleteCompleted: number;
  willDeleteFailed: number;
  willDeleteTotal: number;
  deletedCount: number;
  cosDeletedCount: number;
  skippedActiveCount: number;
  completedCutoff: string | null;
  failedCutoff: string | null;
  durationMs: number;
  truncated: boolean;
  message: string;
}

export const getDataCleanupPolicies = () =>
  request.get<DataCleanupPoliciesResponse>({
    url: "/system/data-cleanup/policies",
  });

export const saveDataCleanupPolicy = (data: UpsertDataCleanupPolicyPayload) =>
  request.put<DataCleanupPolicyItem>({
    url: "/system/data-cleanup/policies",
    data,
  });

export const previewDataCleanup = (data: RunDataCleanupPayload) =>
  request.post<DataCleanupExecutionResult>({
    url: "/system/data-cleanup/preview",
    data,
  });

export const runDataCleanupNow = (data: RunDataCleanupPayload) =>
  request.post<DataCleanupExecutionResult>({
    url: "/system/data-cleanup/run",
    data,
  });
