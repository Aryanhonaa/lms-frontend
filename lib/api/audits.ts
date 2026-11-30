import { apiClient, ApiClientError, apiUpload } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/env";
import type {
  AuditBatchOption,
  AuditTraineeRow,
  AuditTraineeSummary,
  AuditType,
  TraineeAudit,
} from "@/types/audit";

export async function listAuditBatches(role: "trainer" | "admin" = "trainer"): Promise<{ batches: AuditBatchOption[] }> {
  return apiClient(`/${role}/audits/batches`);
}

export async function listAuditBatchTrainees(
  batchId: string,
  role: "trainer" | "admin" = "trainer",
): Promise<{ trainees: AuditTraineeRow[] }> {
  return apiClient(`/${role}/audits/batches/${batchId}/trainees`);
}

export async function listAudits(
  query: {
    batchId?: string;
    traineeId?: string;
    type?: AuditType;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  },
  role: "trainer" | "admin" = "trainer",
): Promise<{ audits: TraineeAudit[]; page: number; pageSize: number; total: number; totalPages: number }> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return apiClient(`/${role}/audits${suffix}`);
}

export async function getAudit(auditId: string, role: "trainer" | "admin" = "trainer"): Promise<{ audit: TraineeAudit }> {
  return apiClient(`/${role}/audits/${auditId}`);
}

export async function getTraineeAudits(
  traineeId: string,
  batchId: string,
  role: "trainer" | "admin" = "trainer",
): Promise<AuditTraineeSummary> {
  return apiClient(`/${role}/trainees/${traineeId}/audits?batchId=${encodeURIComponent(batchId)}`);
}

export async function createAudit(input: {
  traineeId: string;
  batchId: string;
  auditType: AuditType;
  auditDate: string;
  callDurationSeconds?: number | null;
  score: number;
  maxScore: number;
  feedback: string;
  files: File[];
}): Promise<{ audit: TraineeAudit }> {
  const body = new FormData();
  body.append("traineeId", input.traineeId);
  body.append("batchId", input.batchId);
  body.append("auditType", input.auditType);
  body.append("auditDate", input.auditDate);
  if (input.callDurationSeconds != null) {
    body.append("callDurationSeconds", String(input.callDurationSeconds));
  }
  body.append("score", String(input.score));
  body.append("maxScore", String(input.maxScore));
  body.append("feedback", input.feedback);
  for (const file of input.files) {
    body.append("files", file);
  }
  return apiUpload("/trainer/audits", body);
}

export function createAuditWithProgress(
  input: {
    traineeId: string;
    batchId: string;
    auditType: AuditType;
    auditDate: string;
    callDurationSeconds?: number | null;
    score: number;
    maxScore: number;
    feedback: string;
    files: File[];
  },
  onProgress?: (percent: number) => void,
): { promise: Promise<{ audit: TraineeAudit }>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<{ audit: TraineeAudit }>((resolve, reject) => {
    xhr.open("POST", `${getApiBaseUrl()}/trainer/audits`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          success: boolean;
          data?: { audit: TraineeAudit };
          error?: { message: string; code: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.success && payload.data) {
          resolve(payload.data);
          return;
        }
        reject(
          new ApiClientError(
            xhr.status,
            payload.error?.message ?? "Unable to save the audit.",
            payload.error?.code ?? "REQUEST_FAILED",
          ),
        );
      } catch {
        reject(new ApiClientError(xhr.status, "Unable to save the audit.", "REQUEST_FAILED"));
      }
    };
    xhr.onerror = () => reject(new ApiClientError(0, "Network problem while uploading.", "NETWORK_ERROR"));
    xhr.onabort = () => reject(new ApiClientError(0, "Upload cancelled.", "UPLOAD_CANCELLED"));

    const body = new FormData();
    body.append("traineeId", input.traineeId);
    body.append("batchId", input.batchId);
    body.append("auditType", input.auditType);
    body.append("auditDate", input.auditDate);
    if (input.callDurationSeconds != null) {
      body.append("callDurationSeconds", String(input.callDurationSeconds));
    }
    body.append("score", String(input.score));
    body.append("maxScore", String(input.maxScore));
    body.append("feedback", input.feedback);
    for (const file of input.files) {
      body.append("files", file);
    }
    xhr.send(body);
  });
  return { promise, cancel: () => xhr.abort() };
}

export async function updateAudit(
  auditId: string,
  input: {
    auditDate?: string;
    callDurationSeconds?: number | null;
    score?: number;
    maxScore?: number;
    feedback?: string;
  },
): Promise<{ audit: TraineeAudit }> {
  return apiClient(`/trainer/audits/${auditId}`, { method: "PATCH", body: input });
}

export async function deleteAudit(auditId: string): Promise<{ deleted: boolean }> {
  return apiClient(`/trainer/audits/${auditId}`, { method: "DELETE" });
}

export function auditAttachmentUrl(attachmentId: string, role: "trainer" | "admin" = "trainer"): string {
  return `${getApiBaseUrl()}/${role}/audits/attachments/${attachmentId}`;
}

/** Parse mm:ss or hh:mm:ss into seconds. */
export function parseDurationInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return seconds > 0 ? seconds : null;
  }
  const parts = trimmed.split(":").map((part) => Number(part));
  if (parts.some((part) => !Number.isInteger(part) || part < 0)) {
    return null;
  }
  if (parts.length === 2) {
    const [mm, ss] = parts;
    if (ss! >= 60) return null;
    const total = mm! * 60 + ss!;
    return total > 0 ? total : null;
  }
  if (parts.length === 3) {
    const [hh, mm, ss] = parts;
    if (mm! >= 60 || ss! >= 60) return null;
    const total = hh! * 3600 + mm! * 60 + ss!;
    return total > 0 ? total : null;
  }
  return null;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || seconds < 0) {
    return "—";
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}
