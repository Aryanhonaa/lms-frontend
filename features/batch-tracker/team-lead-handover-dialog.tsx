"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { handOver } from "@/lib/api/batch-tracker";
import { handOverToTeamLead, listTeamLeadOptions, reassignHandover, type TeamLeadOption } from "@/lib/api/team-lead";
import { ApiClientError } from "@/lib/api/client";
import { useAuth } from "@/providers/auth-provider";

export type HandoverCandidate = {
  traineeId: string;
  name: string;
  email: string;
  eligible: boolean;
  reason: string;
  activeHandover?: { id: string; teamLeadName: string } | null;
};

export function TeamLeadHandoverDialog({
  batchId,
  batchName,
  candidates,
  preselected,
  enrollmentIds,
  onClose,
  onDone,
}: {
  batchId: string;
  batchName: string;
  candidates: HandoverCandidate[];
  preselected: string[];
  enrollmentIds?: string[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { user } = useAuth();
  const [leads, setLeads] = useState<TeamLeadOption[]>([]);
  const [teamLeadId, setTeamLeadId] = useState("");
  const [selected, setSelected] = useState<string[]>(preselected);
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listTeamLeadOptions().then((payload) => setLeads(payload.teamLeads)).catch(() => setLeads([]));
  }, []);

  const visibleLeads = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return leads;
    return leads.filter((lead) => `${lead.name} ${lead.email}`.toLowerCase().includes(needle));
  }, [leads, query]);

  const needsOverride = candidates.some((row) => selected.includes(row.traineeId) && !row.eligible);
  const alreadyActive = candidates.filter((row) => selected.includes(row.traineeId) && row.activeHandover);
  const reassigning = alreadyActive.length > 0 && alreadyActive.length === selected.length && user?.role === "SUPER_ADMIN";

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (reassigning) {
        await Promise.all(alreadyActive.map((row) => reassignHandover(row.activeHandover!.id, teamLeadId, notes)));
        onDone(`Reassigned ${alreadyActive.length} trainee${alreadyActive.length === 1 ? "" : "s"}.`);
        onClose();
        return;
      }
      const lead = leads.find((row) => row.id === teamLeadId);
      if (enrollmentIds && enrollmentIds.length > 0) {
        if (!lead?.teamId) {
          setError("This Team Lead has no team name yet. Edit the Team Lead and add one.");
          return;
        }
        const payload = await handOver("admin", batchId, { enrollmentIds, teamId: lead.teamId });
        onDone(
          `Handed ${payload.handedOver} trainee${payload.handedOver === 1 ? "" : "s"} to ${lead.teamName ?? lead.name}.`,
        );
      } else {
        const payload = await handOverToTeamLead({
          traineeIds: selected,
          batchId,
          teamLeadId,
          notes,
          overrideReason: needsOverride ? reason : undefined,
        });
        onDone(
          `Handed ${payload.handedOver} trainee${payload.handedOver === 1 ? "" : "s"} to ${lead?.teamName ?? "the Team Lead"}.${
            payload.skipped.length ? ` ${payload.skipped.length} skipped.` : ""
          }`,
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to hand over.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open title={`Hand over · ${batchName}`} onClose={onClose}>
      <div className="space-y-4">
        <ul className="max-h-48 space-y-2 overflow-auto text-sm">
          {candidates.map((row) => (
            <li key={row.traineeId} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={selected.includes(row.traineeId)}
                onChange={(event) =>
                  setSelected((current) =>
                    event.target.checked ? [...current, row.traineeId] : current.filter((id) => id !== row.traineeId),
                  )
                }
              />
              <span>
                {row.name}
                <span className="block text-xs text-slate-500">{row.email} · {row.eligible ? row.reason : `Not eligible — ${row.reason}`}</span>
              </span>
            </li>
          ))}
        </ul>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Team Lead" className="w-full rounded-xl border px-3 py-2 text-sm" />
        <select value={teamLeadId} onChange={(event) => setTeamLeadId(event.target.value)} className="w-full rounded-xl border px-3 py-2 text-sm">
          <option value="">Choose a team</option>
          {visibleLeads.map((lead) => (
            <option key={lead.id} value={lead.id}>{lead.teamName ? `${lead.teamName} · ` : ""}{lead.name} · {lead.traineeCount} trainees</option>
          ))}
        </select>
        <textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Notes (optional)" className="w-full rounded-xl border px-3 py-2 text-sm" rows={3} />
        {needsOverride && user?.role === "SUPER_ADMIN" ? (
          <textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Override reason (required)" className="w-full rounded-xl border px-3 py-2 text-sm" rows={2} />
        ) : null}
        {alreadyActive.length > 0 ? (
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p className="font-medium">Already handed over</p>
            <ul className="mt-1 space-y-1">
              {alreadyActive.map((row) => (
                <li key={row.traineeId}>
                  {row.name} is with {row.activeHandover?.teamLeadName}.
                </li>
              ))}
            </ul>
            {user?.role === "SUPER_ADMIN" ? (
              <p className="mt-2">You can reassign them to the Team Lead selected above.</p>
            ) : (
              <p className="mt-2">Only a Super Admin can reassign an active handover. Uncheck those people to continue.</p>
            )}
          </div>
        ) : null}
        {needsOverride && user?.role !== "SUPER_ADMIN" ? (
          <p className="text-sm text-amber-700">Only a Super Admin can hand over a trainee who has not finished every course. Uncheck those people or ask a Super Admin.</p>
        ) : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            disabled={
              busy ||
              !teamLeadId ||
              selected.length === 0 ||
              (needsOverride && user?.role === "SUPER_ADMIN" && reason.trim().length < 8) ||
              (alreadyActive.length > 0 && user?.role !== "SUPER_ADMIN")
            }
            onClick={() => void submit()}
          >
            {reassigning ? "Reassign" : "Confirm handover"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
