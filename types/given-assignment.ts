export type GivenSubmissionType = "TEXT" | "FILE" | "LINK" | "ANY";
export type GivenAssignmentStatus = "DRAFT" | "PUBLISHED" | "CLOSED";
export type GivenSubmissionStatus = "SUBMITTED" | "RETURNED_FOR_CHANGES" | "GRADED";

export type GivenAttachment = { label: string; url: string };

export type GivenAssignmentListItem = {
  id: string;
  source: "TRAINER";
  title: string;
  status: GivenAssignmentStatus;
  dueAt: string | null;
  submissionType: GivenSubmissionType;
  maxMarks: number | null;
  batch: { id: string; name: string } | null;
  program: { id: string; title: string } | null;
  createdBy: { id: string; name: string };
  counts: { assigned: number; submitted: number; late: number; graded: number; waiting: number };
};

export type GivenTraineeRow = {
  trainee: { id: string; name: string; email: string };
  state: "NOT_SUBMITTED" | "LATE" | GivenSubmissionStatus;
  submission: {
    id: string;
    text: string;
    fileUrls: string[];
    linkUrl: string;
    submittedAt: string;
    isLate: boolean;
    status: GivenSubmissionStatus;
    marks: number | null;
    feedback: string;
    gradedAt: string | null;
    gradedBy: { id: string; name: string } | null;
    versions: unknown;
  } | null;
};

export type GivenAssignmentDetail = {
  assignment: {
    id: string;
    source: "TRAINER";
    title: string;
    instructions: string;
    status: GivenAssignmentStatus;
    dueAt: string | null;
    maxMarks: number | null;
    allowLate: boolean;
    includeFuture: boolean;
    submissionType: GivenSubmissionType;
    attachments: GivenAttachment[];
    batch: { id: string; name: string; programId?: string } | null;
    program: { id: string; title: string } | null;
    createdBy: { id: string; name: string; email: string };
  };
  trainees: GivenTraineeRow[];
};

export type TraineeGivenAssignment = {
  id: string;
  source: "TRAINER";
  title: string;
  status: GivenAssignmentStatus;
  dueAt: string | null;
  overdue: boolean;
  dueToday: boolean;
  batch: { id: string; name: string } | null;
  program: { id: string; title: string } | null;
  submission: { id: string; status: GivenSubmissionStatus; isLate: boolean; marks: number | null; submittedAt: string } | null;
};

export type TraineeGivenDetail = {
  assignment: {
    id: string;
    title: string;
    instructions: string;
    status: GivenAssignmentStatus;
    dueAt: string | null;
    maxMarks: number | null;
    allowLate: boolean;
    submissionType: GivenSubmissionType;
    attachments: GivenAttachment[];
    batch: { id: string; name: string } | null;
    program: { id: string; title: string } | null;
  };
  submission: {
    id: string;
    text: string;
    fileUrls: string[];
    linkUrl: string;
    submittedAt: string;
    isLate: boolean;
    status: GivenSubmissionStatus;
    marks: number | null;
    feedback: string;
    gradedAt: string | null;
    versions: unknown;
  } | null;
};
