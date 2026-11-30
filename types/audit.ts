export type AuditType = "CALL" | "CHAT";

export type AuditPerson = {
  id: string;
  name: string;
  email: string;
};

export type AuditAttachment = {
  id: string;
  kind: "RECORDING" | "SCREENSHOT";
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
};

export type TraineeAudit = {
  id: string;
  traineeId: string;
  batchId: string;
  trainerId: string;
  auditType: AuditType;
  auditDate: string;
  callDurationSeconds: number | null;
  score: number;
  maxScore: number;
  feedback: string;
  createdAt: string;
  updatedAt: string;
  edited: boolean;
  trainee: AuditPerson;
  trainer: AuditPerson;
  batch: {
    id: string;
    name: string;
    programId: string;
    programTitle: string;
  };
  attachments: AuditAttachment[];
};

export type AuditBatchOption = {
  id: string;
  name: string;
  code: string | null;
  startDate: string | null;
  programId: string;
  programTitle: string;
  traineeCount: number;
};

export type AuditTraineeRow = {
  id: string;
  name: string;
  email: string;
  enrollmentId: string;
  auditCount: number;
  lastAuditDate: string | null;
  averageScore: number | null;
};

export type AuditTraineeSummary = {
  summary: {
    total: number;
    callCount: number;
    chatCount: number;
    averageScore: number | null;
    trend: Array<{
      id: string;
      auditDate: string;
      auditType: AuditType;
      score: number;
      maxScore: number;
    }>;
  };
  audits: TraineeAudit[];
};
