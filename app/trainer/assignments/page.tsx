import { Suspense } from "react";
import { UnifiedAssignmentBoard } from "@/features/assignments/unified-assignment-board";

export default function TrainerAssignmentsPage() {
  return (
    <Suspense fallback={null}>
      <UnifiedAssignmentBoard />
    </Suspense>
  );
}
