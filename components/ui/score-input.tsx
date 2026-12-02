"use client";

type ScoreInputProps = {
  value: string;
  max?: number | null;
  disabled?: boolean;
  label?: string;
  "aria-label"?: string;
  onChange: (value: string) => void;
};

/** Compact whole-number score field with optional max suffix. */
export function ScoreInput({
  value,
  max = null,
  disabled,
  label = "Score",
  "aria-label": ariaLabel,
  onChange,
}: ScoreInputProps) {
  function handleChange(raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      onChange("");
      return;
    }
    const next = Number(digits);
    if (max != null && next > max) {
      onChange(String(max));
      return;
    }
    onChange(String(next));
  }

  return (
    <label className="inline-flex flex-col gap-2">
      <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</span>
      <span className="inline-flex items-stretch overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          disabled={disabled}
          aria-label={ariaLabel ?? (max != null ? `${label} out of ${max}` : label)}
          value={value}
          onChange={(event) => handleChange(event.target.value)}
          className="w-14 bg-transparent px-2 py-2 text-center text-base font-semibold tabular-nums text-slate-900 outline-none placeholder:text-slate-300 disabled:opacity-50"
          placeholder="0"
        />
        {max != null ? (
          <span className="flex items-center border-l border-slate-200 bg-slate-50 px-2.5 text-sm font-medium text-slate-500">
            / {max}
          </span>
        ) : null}
      </span>
    </label>
  );
}
