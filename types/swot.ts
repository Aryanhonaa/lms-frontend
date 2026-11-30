export type SwotFields = {
  strengths: string;
  weaknesses: string;
  opportunities: string;
  threats: string;
  notes: string;
  sharedWithTrainee: boolean;
};

export type SwotVersion = SwotFields & {
  id: string;
  traineeId: string;
  batchId: string;
  batchName: string;
  programId: string;
  programTitle: string;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string };
};

export type SwotBatchOption = {
  id: string;
  name: string;
  programId: string;
  programTitle: string;
  enrollmentId: string;
  rootBatchId?: string;
  rootBatchName?: string;
};

export type TrainerSwotView = {
  trainee: { id: string; name: string; email: string };
  batchId: string;
  batches: SwotBatchOption[];
  latest: SwotVersion | null;
  history: SwotVersion[];
};

export type SwotStatusRow = {
  traineeId: string;
  hasSwot: boolean;
  lastUpdatedAt: string | null;
};

export type AdminSwotView = {
  trainee: { id: string; name: string; email: string };
  batches: Array<{
    batchId: string;
    batchName: string;
    programTitle: string;
    latest: SwotVersion;
    history: SwotVersion[];
  }>;
};
