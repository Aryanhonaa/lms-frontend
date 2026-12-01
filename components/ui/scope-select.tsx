"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Search } from "lucide-react";

export type ScopeSelectOption = {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  badge?: string;
  leading?: ReactNode;
};

type Props = {
  label: ReactNode;
  placeholder: string;
  value: string;
  options: ScopeSelectOption[];
  disabled?: boolean;
  loading?: boolean;
  searchPlaceholder?: string;
  emptyLabel?: string;
  onChange: (id: string) => void;
};

export function ScopeSelect({
  label,
  placeholder,
  value,
  options,
  disabled = false,
  loading = false,
  searchPlaceholder = "Search…",
  emptyLabel = "No options",
  onChange,
}: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = options.find((option) => option.id === value) ?? null;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) =>
      `${option.title} ${option.subtitle ?? ""} ${option.meta ?? ""} ${option.badge ?? ""}`
        .toLowerCase()
        .includes(needle),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => searchRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <button
        type="button"
        disabled={disabled || loading}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        className={`mt-1.5 flex w-full items-center gap-3 rounded-xl border bg-white px-3.5 py-3 text-left transition ${
          open
            ? "border-violet-400 ring-2 ring-violet-100"
            : "border-slate-200 hover:border-slate-300"
        } disabled:cursor-not-allowed disabled:opacity-50`}
        onClick={() => {
          if (disabled || loading) return;
          setOpen((current) => !current);
          setQuery("");
        }}
      >
        {selected?.leading ? <span className="shrink-0">{selected.leading}</span> : null}
        <span className="min-w-0 flex-1">
          {selected ? (
            <>
              <span className="block truncate text-base font-semibold text-slate-900">{selected.title}</span>
              {selected.subtitle ? (
                <span className="mt-0.5 block truncate text-xs text-slate-500">{selected.subtitle}</span>
              ) : null}
            </>
          ) : (
            <span className="block text-base font-medium text-slate-400">
              {loading ? "Loading…" : placeholder}
            </span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          id={listId}
          role="listbox"
          className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_40px_rgba(15,23,42,0.14)]"
        >
          <div className="border-b border-slate-100 p-2">
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={searchPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:bg-white"
              />
            </label>
          </div>

          <div className="max-h-72 overflow-y-auto overscroll-contain p-1.5">
            {filtered.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-slate-500">{emptyLabel}</p>
            ) : (
              <ul className="space-y-0.5">
                {filtered.map((option) => {
                  const active = option.id === value;
                  return (
                    <li key={option.id || "__empty"}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                          active ? "bg-violet-50 ring-1 ring-violet-200" : "hover:bg-slate-50"
                        }`}
                        onClick={() => {
                          onChange(option.id);
                          setOpen(false);
                          setQuery("");
                        }}
                      >
                        {option.leading ? <span className="shrink-0">{option.leading}</span> : null}
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900">{option.title}</span>
                            {option.badge ? (
                              <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                {option.badge}
                              </span>
                            ) : null}
                          </span>
                          {option.subtitle ? (
                            <span className="mt-0.5 block truncate text-xs text-slate-500">{option.subtitle}</span>
                          ) : null}
                          {option.meta ? (
                            <span className="mt-0.5 block truncate text-[11px] text-slate-400">{option.meta}</span>
                          ) : null}
                        </span>
                        {active ? <Check className="h-4 w-4 shrink-0 text-violet-600" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
