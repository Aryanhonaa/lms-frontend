export type Role = "SUPER_ADMIN" | "ADMIN" | "TRAINER" | "TRAINEE" | "TEAM_LEAD" | "SALES_EXECUTIVE";

export type ProgramStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "APPROVED"
  | "REJECTED"
  | "PUBLISHED";

export type TrainingMode = "SCHEDULED" | "PROGRESSION";

export type Difficulty = "BEGINNER" | "INTERMEDIATE" | "ADVANCED";

export type ProgramTrainerRole = "OWNER" | "CO_TRAINER";

export type EnrollmentStatus = "ACTIVE" | "COMPLETED" | "WITHDRAWN" | "TERMINATED" | "REMOVED";

export type VideoSource = "YOUTUBE" | "UPLOADED" | "EXTERNAL";

export type ResourceKind = "DOCUMENT" | "ARTICLE" | "GITHUB" | "YOUTUBE" | "WEBSITE" | "TUTORIAL" | "CALL_RECORDING";

export type QuizKind = "PRACTICE_QUIZ" | "WEEKLY_QUIZ" | "WEEKLY_EXAM" | "FINAL_EXAM";
