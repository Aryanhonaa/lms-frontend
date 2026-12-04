import { apiClient } from "@/lib/api/client";

export type SalesExecutiveRow = {
  id: string;
  kind: "SALES_EXECUTIVE" | "HANDOVER";
  source: "SELF_ADDED" | "HANDOVER";
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  tags: string[];
  handoverId: string | null;
  batchId: string | null;
  href: string;
};

export type SalesExecutiveCounts = {
  all: number;
  selfAdded: number;
  handover: number;
};

export type CatalogCourse = {
  id: string;
  title: string;
  category: string;
  unavailableReason: string | null;
};

export type TrainerPerson = {
  id: string;
  name: string;
  email: string;
};

export type JourneyCourse = {
  enrollmentId?: string;
  programId: string;
  title: string;
  progress: number;
  outcome: string;
  trainers?: TrainerPerson[];
  lessons: Array<{ title: string; status: string }>;
  quizzes: Array<{ title: string; status: string; score: number | null }>;
  assignments: Array<{ title: string; status: string; score: number | null }>;
};

export type SalesProfile = {
  source: "SELF_ADDED" | "HANDOVER";
  readOnly: true;
  person: { id: string; name: string; email: string; isActive: boolean };
  summary: {
    enrolledCourses: number;
    overallProgress: number;
    avgScore: number | null;
    assignmentsSubmitted: number;
    pendingRequests: number;
    audits: number;
    swots: number;
  };
  handover: { id: string; handedOverAt: string; notes: string } | null;
  batches: Array<{ id: string; name: string }>;
  batch: {
    id: string;
    name: string;
    code: string | null;
    startDate: string | null;
    endDate: string | null;
    actualCompletionDate: string | null;
    trainers: Array<{ id: string; name: string; email: string; role: string }>;
  } | null;
  courses: Array<{
    enrollmentId?: string;
    programId: string;
    title: string;
    progress: number;
    outcome: string;
    status?: string;
    joinedAt?: string;
    completedItems?: number;
    certificate?: { certificateId: string; status: string; finalScore: number; issuedAt: string } | null;
    trainers: Array<{ id: string; name: string; email: string }>;
    lessons: Array<{ title: string; status: string }>;
    quizzes: Array<{ title: string; status: string; score: number | null }>;
    assignments: Array<{ title: string; status: string; score: number | null }>;
  }>;
  quizzes: Array<{
    id: string;
    programTitle: string;
    quiz: { title: string; kind: string };
    score: number | null;
    passed: boolean | null;
    submittedAt: string | null;
    answers: Array<{
      prompt: string;
      type: string;
      selected: string[];
      textAnswer: string;
      pointsAwarded: number;
      points: number;
      trainerComment: string;
      isCorrect: boolean | null;
    }>;
  }>;
  assignments: Array<{
    kind: string;
    id: string;
    title: string;
    body: string;
    link: string;
    isLate: boolean;
    score: number | null;
    feedback: string;
    status: string;
    submittedAt: string | null;
  }>;
  attendance: {
    tracked: boolean;
    records: Array<{ status: string; title: string; startsAt: string }>;
    activities: Array<{ id: string; title: string; startsAt: string }>;
    usage: Array<{ id: string; startedAt: string; durationSeconds: number }>;
  };
  swot: Array<{
    id: string;
    strengths: string;
    weaknesses: string;
    opportunities: string;
    threats: string;
    createdAt: string;
    author: { name: string };
  }>;
  audits: Array<{
    id: string;
    type: string;
    date: string;
    score: number | null;
    maxScore: number | null;
    feedback: string;
    trainer: { name: string };
  }>;
  timeline: Array<{ at: string; kind: string; label: string }>;
  requests: Array<{
    id: string;
    status: string;
    notes: string;
    createdAt: string;
    course: { id: string; title: string };
  }>;
};

/** @deprecated use SalesProfile */
export type SalesJourney = SalesProfile;

export type CourseRequestRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  notes: string;
  reviewNotes: string;
  createdAt: string;
  reviewedAt: string | null;
  enrollmentId: string | null;
  suggestedTrainerId?: string | null;
  salesExecutive: { id: string; name: string; email: string };
  course: { id: string; title: string };
  teamLead: { id: string; name: string; email: string };
  trainers: TrainerPerson[];
};

export function listSalesExecutives(query?: { q?: string; status?: string; source?: string }) {
  const params = new URLSearchParams();
  if (query?.q) params.set("q", query.q);
  if (query?.status && query.status !== "all") params.set("status", query.status);
  if (query?.source && query.source !== "all") params.set("source", query.source);
  const suffix = params.toString();
  return apiClient<{ salesExecutives: SalesExecutiveRow[]; counts: SalesExecutiveCounts }>(
    `/team-lead/sales-executives${suffix ? `?${suffix}` : ""}`,
  );
}

export function createSalesExecutive(body: { name: string; email: string; password: string; courseIds?: string[]; notes?: string }) {
  return apiClient<{ salesExecutive: { id: string; name: string; email: string } }>("/team-lead/sales-executives", {
    method: "POST",
    body,
  });
}

export function updateSalesExecutive(
  id: string,
  body: { name?: string; email?: string; password?: string; isActive?: boolean },
) {
  return apiClient(`/team-lead/sales-executives/${id}`, { method: "PATCH", body });
}

export function salesCourseCatalog(salesExecutiveId?: string) {
  const params = new URLSearchParams();
  if (salesExecutiveId) params.set("salesExecutiveId", salesExecutiveId);
  const suffix = params.toString();
  return apiClient<{ courses: CatalogCourse[] }>(`/team-lead/course-catalog${suffix ? `?${suffix}` : ""}`);
}

export function requestSalesCourses(body: { salesExecutiveId: string; courseIds: string[]; notes?: string }) {
  return apiClient<{ created: Array<{ id: string; title: string }>; skipped: Array<{ courseId: string; reason: string }> }>(
    "/team-lead/course-requests",
    { method: "POST", body },
  );
}

export function salesJourney(id: string, batchId?: string) {
  const query = batchId ? `?batchId=${encodeURIComponent(batchId)}` : "";
  return apiClient<SalesProfile>(`/team-lead/sales-executives/${id}/journey${query}`);
}

export function listCourseRequests(status?: string) {
  const params = new URLSearchParams();
  if (status && status !== "ALL") params.set("status", status);
  const suffix = params.toString();
  return apiClient<{ requests: CourseRequestRow[] }>(`/admin/course-requests${suffix ? `?${suffix}` : ""}`);
}

export async function listAdminTrainers() {
  const payload = await apiClient<{ trainers: Array<{ id: string; name: string; email: string; isActive?: boolean }> }>(
    "/admin/trainers",
  );
  return {
    trainers: payload.trainers
      .filter((row) => row.isActive !== false)
      .map((row) => ({ id: row.id, name: row.name, email: row.email })),
  };
}

export function pendingCourseRequestCount() {
  return apiClient<{ count: number }>("/admin/course-requests/pending-count");
}

export function approveCourseRequest(id: string, body: { trainerIds: string[]; reviewNotes?: string }) {
  return apiClient<{ approved: boolean; courseTitle: string; trainerCount: number }>(
    `/admin/course-requests/${id}/approve`,
    { method: "POST", body },
  );
}

export function rejectCourseRequest(id: string, reviewNotes: string) {
  return apiClient(`/admin/course-requests/${id}/reject`, { method: "POST", body: { reviewNotes } });
}

export function updateDirectEnrollmentTrainers(enrollmentId: string, trainerIds: string[]) {
  return apiClient<{ trainers: TrainerPerson[] }>(`/admin/direct-enrollments/${enrollmentId}/trainers`, {
    method: "PUT",
    body: { trainerIds },
  });
}
