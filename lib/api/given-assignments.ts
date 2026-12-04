import { apiClient, ApiClientError } from "@/lib/api/client";
import { getApiBaseUrl } from "@/lib/env";
import type {
  GivenAssignmentDetail,
  GivenAssignmentListItem,
  GivenAttachment,
  GivenAssignmentStatus,
  GivenSubmissionType,
  TraineeGivenAssignment,
  TraineeGivenDetail,
} from "@/types/given-assignment";

export function givenFileOpenUrl(role: "trainee" | "trainer" | "admin", assignmentId: string, fileRef: string) {
  if (fileRef.startsWith("storage:")) {
    return `${getApiBaseUrl()}/${role}/given-assignments/${assignmentId}/files?ref=${encodeURIComponent(fileRef)}`;
  }
  return fileRef;
}

export function givenFileLabel(fileRef: string) {
  if (fileRef.startsWith("storage:")) {
    const raw = fileRef.slice("storage:".length);
    const pipe = raw.indexOf("|");
    if (pipe >= 0) {
      try {
        return decodeURIComponent(raw.slice(pipe + 1)) || "Uploaded file";
      } catch {
        return raw.slice(pipe + 1) || "Uploaded file";
      }
    }
    return raw.split("/").pop() || "Uploaded file";
  }
  try {
    const parsed = new URL(fileRef);
    return parsed.pathname.split("/").filter(Boolean).pop() || fileRef;
  } catch {
    return fileRef;
  }
}

export function uploadMyGivenAssignmentFile(
  assignmentId: string,
  file: File,
  onProgress?: (percent: number) => void,
): { promise: Promise<{ url: string; fileName: string }>; cancel: () => void } {
  const xhr = new XMLHttpRequest();
  const promise = new Promise<{ url: string; fileName: string }>((resolve, reject) => {
    xhr.open("POST", `${getApiBaseUrl()}/trainee/given-assignments/${assignmentId}/files`);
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
          data?: { file: { url: string; fileName: string } };
          error?: { message: string; code: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.success && payload.data?.file) {
          resolve(payload.data.file);
          return;
        }
        reject(
          new ApiClientError(
            xhr.status,
            payload.error?.message ?? "Unable to upload the file.",
            payload.error?.code ?? "REQUEST_FAILED",
          ),
        );
      } catch {
        reject(new ApiClientError(xhr.status, "Unable to upload the file.", "REQUEST_FAILED"));
      }
    };
    xhr.onerror = () =>
      reject(new ApiClientError(0, "Network problem while uploading. Please try again.", "NETWORK_ERROR"));
    xhr.onabort = () => reject(new ApiClientError(0, "Upload cancelled.", "UPLOAD_CANCELLED"));
    const body = new FormData();
    body.append("file", file);
    xhr.send(body);
  });

  return { promise, cancel: () => xhr.abort() };
}

export type GivenAudienceScope = "BATCH" | "SALES_EXECUTIVES";

export type CreateGivenAssignmentInput = {
  title: string;
  instructions: string;
  batchId?: string | null;
  programId?: string | null;
  dueAt?: string | null;
  maxMarks?: number | null;
  allowLate: boolean;
  includeFuture: boolean;
  submissionType: GivenSubmissionType;
  attachments: GivenAttachment[];
  status: "DRAFT" | "PUBLISHED";
  target: {
    type: "BATCH" | "TRAINEES" | "SALES_EXECUTIVES";
    traineeIds?: string[];
    includeFuture?: boolean;
    all?: boolean;
  };
};

export function listGivenRoster(query: { batchId?: string; scope?: "sales"; programId?: string }) {
  const params = new URLSearchParams();
  if (query.batchId) params.set("batchId", query.batchId);
  if (query.scope) params.set("scope", query.scope);
  if (query.programId) params.set("programId", query.programId);
  const suffix = params.toString();
  return apiClient<{ trainees: Array<{ id: string; name: string; email: string }> }>(
    `/trainer/given-assignments/roster${suffix ? `?${suffix}` : ""}`,
  );
}

export function listGivenAssignments(query?: { batchId?: string; status?: GivenAssignmentStatus }) {
  const params = new URLSearchParams();
  if (query?.batchId) params.set("batchId", query.batchId);
  if (query?.status) params.set("status", query.status);
  const suffix = params.toString();
  return apiClient<{ assignments: GivenAssignmentListItem[] }>(`/trainer/given-assignments${suffix ? `?${suffix}` : ""}`);
}

export function createGivenAssignment(input: CreateGivenAssignmentInput) {
  return apiClient<GivenAssignmentDetail>("/trainer/given-assignments", { method: "POST", body: input });
}

export function getGivenAssignment(id: string) {
  return apiClient<GivenAssignmentDetail>(`/trainer/given-assignments/${id}`);
}

export function updateGivenAssignment(id: string, input: Partial<CreateGivenAssignmentInput> & { status?: GivenAssignmentStatus; addTraineeIds?: string[] }) {
  return apiClient<GivenAssignmentDetail>(`/trainer/given-assignments/${id}`, { method: "PATCH", body: input });
}

export function deleteGivenAssignment(id: string) {
  return apiClient<{ closed: boolean; deleted: boolean }>(`/trainer/given-assignments/${id}`, { method: "DELETE" });
}

export function gradeGivenSubmission(assignmentId: string, submissionId: string, input: { action: "GRADE" | "RETURN"; marks?: number | null; feedback?: string }) {
  return apiClient<GivenAssignmentDetail>(`/trainer/given-assignments/${assignmentId}/submissions/${submissionId}/grade`, {
    method: "POST",
    body: input,
  });
}

export type GivenReviewSubmission = {
  id: string;
  assignmentId: string;
  title: string;
  maxMarks: number | null;
  batch: { id: string; name: string } | null;
  program: { id: string; title: string } | null;
  trainee: { id: string; name: string; email: string; avatarUrl?: string | null };
  submittedAt: string;
  gradedAt: string | null;
  marks: number | null;
  isLate: boolean;
  status: "SUBMITTED" | "GRADED";
  type: "ASSIGNMENT";
};

export function listGivenReviewQueue(status: "SUBMITTED" | "GRADED" = "SUBMITTED") {
  const query = status === "GRADED" ? "?status=GRADED" : "";
  return apiClient<{ submissions: GivenReviewSubmission[]; total: number; gradedThisWeek: number }>(`/trainer/given-assignments/review${query}`);
}

export function getGivenPendingCount() {
  return apiClient<{ pending: number }>("/trainer/given-assignments/pending-count");
}

export const ASSIGNMENTS_CHANGED_EVENT = "lms:assignments-changed";

export function notifyAssignmentsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ASSIGNMENTS_CHANGED_EVENT));
  }
}

export function listMyGivenAssignments() {
  return apiClient<{ assignments: TraineeGivenAssignment[] }>("/trainee/given-assignments");
}

export function getMyGivenAssignment(id: string) {
  return apiClient<TraineeGivenDetail>(`/trainee/given-assignments/${id}`);
}

export function submitMyGivenAssignment(id: string, input: { text?: string; fileUrls?: string[]; linkUrl?: string }) {
  return apiClient<{ submission: { id: string; status: string; isLate: boolean } }>(`/trainee/given-assignments/${id}/submit`, {
    method: "POST",
    body: input,
  });
}

export function listAdminGivenAssignments(query?: { batchId?: string; status?: GivenAssignmentStatus }) {
  const params = new URLSearchParams();
  if (query?.batchId) params.set("batchId", query.batchId);
  if (query?.status) params.set("status", query.status);
  const suffix = params.toString();
  return apiClient<{ assignments: GivenAssignmentListItem[] }>(`/admin/given-assignments${suffix ? `?${suffix}` : ""}`);
}
