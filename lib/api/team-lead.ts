import { apiClient } from "@/lib/api/client";
import type { ProgramTree } from "@/types/program";

export type TeamLeadOption = { id: string; name: string; email: string; teamId: string | null; teamName: string | null; traineeCount: number };

export async function listTeamLeadOptions(): Promise<{ teamLeads: TeamLeadOption[] }> {
  return apiClient("/admin/team-leads");
}

export async function handOverToTeamLead(input: {
  traineeIds: string[];
  batchId: string;
  teamLeadId: string;
  notes?: string;
  overrideReason?: string;
}): Promise<{ handedOver: number; skipped: Array<{ traineeId: string; reason: string }> }> {
  return apiClient("/admin/handovers", { method: "POST", body: input });
}

export async function listTraineeHandovers(traineeId: string): Promise<{ handovers: TeamLeadHandover[] }> {
  return apiClient(`/admin/trainees/${traineeId}/handovers`);
}

export async function reassignHandover(handoverId: string, teamLeadId: string, notes?: string) {
  return apiClient(`/admin/handovers/${handoverId}/reassign`, { method: "POST", body: { teamLeadId, notes } });
}

export async function revokeHandover(handoverId: string, reason?: string) {
  return apiClient(`/admin/handovers/${handoverId}/revoke`, { method: "POST", body: { reason } });
}

export type TeamLeadHandover = {
  id: string;
  status: "ACTIVE" | "REVOKED";
  handedOverAt: string;
  notes: string;
  overrideReason: string;
  revokedAt: string | null;
  teamLead: { id: string; name: string; email: string };
  handedOverBy: { id: string; name: string };
  batch: { id: string; name: string; code: string | null };
};

export async function listMyTrainees(query: { q?: string; batchId?: string; page?: number }): Promise<MyTraineesPage> {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.batchId) params.set("batchId", query.batchId);
  if (query.page) params.set("page", String(query.page));
  const suffix = params.toString() ? `?${params}` : "";
  return apiClient(`/team-lead/trainees${suffix}`);
}

export type MyTraineesPage = {
  page: number;
  pageSize: number;
  total: number;
  batches: Array<{ id: string; name: string }>;
  trainees: Array<{
    handoverId: string;
    handedOverAt: string;
    trainee: { id: string; name: string; email: string };
    batch: { id: string; name: string; code: string | null };
    programs: string[];
    completion: number;
    outcome: string | null;
  }>;
};

export async function getTraineeJourney(traineeId: string, batchId?: string): Promise<TraineeJourney> {
  const query = batchId ? `?batchId=${encodeURIComponent(batchId)}` : "";
  return apiClient(`/team-lead/trainees/${traineeId}${query}`);
}

export type TraineeJourney = {
  trainee: { id: string; name: string; email: string };
  handover: { id: string; handedOverAt: string; notes: string };
  batches: Array<{ id: string; name: string }>;
  batch: {
    id: string;
    name: string;
    code: string | null;
    startDate: string | null;
    endDate: string | null;
    actualCompletionDate: string | null;
    trainers: Array<{ id: string; name: string; email: string; role: string }>;
  };
  courses: Array<{
    program: { id: string; title: string };
    status: string;
    outcome: string;
    progress: number;
    joinedAt: string;
    completedItems: number;
    certificate: { certificateId: string; status: string; finalScore: number; issuedAt: string } | null;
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
  audits: Array<{ id: string; type: string; date: string; score: number | null; maxScore: number | null; feedback: string; trainer: { name: string } }>;
  timeline: Array<{ at: string; kind: string; label: string }>;
};

export async function listTeamLeadCourses(): Promise<{
  courses: Array<{ id: string; title: string; description: string; category: string; status: string }>;
}> {
  return apiClient("/team-lead/courses");
}

export async function getTeamLeadCourse(courseId: string): Promise<{
  program: ProgramTree;
  readOnly: true;
  feedback: TeamLeadFeedbackItem[];
}> {
  return apiClient(`/team-lead/courses/${courseId}`);
}

export async function addTeamLeadFeedback(
  courseId: string,
  input: { comment: string; rating?: number | null; lessonId?: string | null; quizId?: string | null },
): Promise<{ feedback: { id: string } }> {
  return apiClient(`/team-lead/courses/${courseId}/feedback`, { method: "POST", body: input });
}

export type TeamLeadFeedbackItem = {
  id: string;
  rating: number | null;
  comment: string;
  status: "NEW" | "ACKNOWLEDGED" | "RESOLVED";
  reply: string;
  createdAt: string;
  course?: { id: string; title: string };
  author?: { id: string; name: string; email: string };
  lesson?: { title: string } | null;
  quiz?: { title: string } | null;
  repliedBy?: { name: string } | null;
};

export async function listMyTeamLeadFeedback(): Promise<{ feedback: TeamLeadFeedbackItem[] }> {
  return apiClient("/team-lead/feedback");
}

export async function listAdminTeamLeadFeedback(status?: string): Promise<{ feedback: TeamLeadFeedbackItem[] }> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiClient(`/admin/team-lead-feedback${query}`);
}

export async function listTrainerTeamLeadFeedback(programId: string): Promise<{ feedback: TeamLeadFeedbackItem[] }> {
  return apiClient(`/trainer/programs/${programId}/team-lead-feedback`);
}

export async function updateTeamLeadFeedback(
  id: string,
  input: { status?: string; reply?: string },
  audience: "admin" | "trainer",
): Promise<{ feedback: TeamLeadFeedbackItem }> {
  return apiClient(`/${audience}/team-lead-feedback/${id}`, { method: "PATCH", body: input });
}
