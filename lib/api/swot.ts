import { apiClient } from "@/lib/api/client";
import type { AdminSwotView, SwotFields, SwotStatusRow, SwotVersion, TrainerSwotView } from "@/types/swot";

export function getTrainerSwot(traineeId: string, batchId?: string): Promise<TrainerSwotView> {
  const query = batchId ? `?batchId=${encodeURIComponent(batchId)}` : "";
  return apiClient(`/trainer/trainees/${traineeId}/swot${query}`);
}

export function saveTrainerSwot(
  traineeId: string,
  body: SwotFields & { batchId: string },
): Promise<{ swot: SwotVersion }> {
  return apiClient(`/trainer/trainees/${traineeId}/swot`, { method: "POST", body });
}

export function getBatchSwotStatus(
  batchId: string,
  role: "trainer" | "admin" = "trainer",
): Promise<{ trainees: SwotStatusRow[] }> {
  return apiClient(`/${role}/batches/${batchId}/swot-status`);
}

export function suggestTrainerSwot(
  traineeId: string,
  batchId: string,
): Promise<Omit<SwotFields, "sharedWithTrainee">> {
  return apiClient(`/trainer/trainees/${traineeId}/swot/suggest?batchId=${encodeURIComponent(batchId)}`);
}

export function getAdminTraineeSwot(traineeId: string): Promise<AdminSwotView> {
  return apiClient(`/admin/trainees/${traineeId}/swot`);
}

export function getMySwot(): Promise<{ swots: SwotVersion[] }> {
  return apiClient("/trainee/swot");
}
