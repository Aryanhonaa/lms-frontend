import { apiClient } from "@/lib/api/client";
import type {
  GivenAssignmentDetail,
  GivenAssignmentListItem,
  GivenAttachment,
  GivenAssignmentStatus,
  GivenSubmissionType,
  TraineeGivenAssignment,
  TraineeGivenDetail,
} from "@/types/given-assignment";

export type CreateGivenAssignmentInput = {
  title: string;
  instructions: string;
  batchId: string;
  programId?: string | null;
  dueAt?: string | null;
  maxMarks?: number | null;
  allowLate: boolean;
  includeFuture: boolean;
  submissionType: GivenSubmissionType;
  attachments: GivenAttachment[];
  status: "DRAFT" | "PUBLISHED";
  target: { type: "BATCH" | "TRAINEES"; traineeIds?: string[]; includeFuture?: boolean };
};

export function listGivenRoster(batchId: string) {
  return apiClient<{ trainees: Array<{ id: string; name: string; email: string }> }>(
    `/trainer/given-assignments/roster?batchId=${encodeURIComponent(batchId)}`,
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
  batch: { id: string; name: string };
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
