export function StatusChip({ label, tone }: { label: string; tone: "pending" | "graded" | "partial" }) {
  const styles =
    tone === "graded"
      ? "bg-[#dcf6e8] text-[#157f4f]"
      : tone === "partial"
        ? "bg-[#fff3d6] text-[#b45309]"
        : "bg-[#fff3d6] text-[#b45309]";
  const dot = tone === "graded" ? "bg-[#157f4f]" : "bg-[#b45309]";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}
