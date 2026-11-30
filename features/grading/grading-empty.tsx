export function GradingEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-[18px] border border-dashed border-[#e8e4f2] bg-white px-5 py-12 text-center">
      <p className="font-[family-name:var(--font-display)] text-lg text-[#1b1630]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#6d6785]">{description}</p>
    </div>
  );
}
