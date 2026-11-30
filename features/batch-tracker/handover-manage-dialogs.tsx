"use client";

import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ApiClientError } from "@/lib/api/client";
import { listTeamLeadOptions, reassignHandover, revokeHandover, type TeamLeadOption } from "@/lib/api/team-lead";

export function RevokeHandoverDialog({
  handoverId,
  traineeName,
  teamLeadName,
  onClose,
  onDone,
}: {
  handoverId: string;
  traineeName: string;
  teamLeadName: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await revokeHandover(handoverId, reason);
      onDone(`${traineeName} is no longer handed to ${teamLeadName}.`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to revoke the handover.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open title="Revoke handover" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm leading-6 text-slate-600">
          This removes {traineeName} from {teamLeadName}. The Team Lead will lose access to this trainee. This cannot be undone from the Team Lead side.
        </p>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Reason (optional)"
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          rows={3}
        />
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="rounded-xl bg-red-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={busy} onClick={() => void confirm()}>
            {busy ? "Revoking…" : "Revoke handover"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export function ReassignHandoverDialog({
  handoverId,
  traineeName,
  teamLeadName,
  onClose,
  onDone,
}: {
  handoverId: string;
  traineeName: string;
  teamLeadName: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [leads, setLeads] = useState<TeamLeadOption[]>([]);
  const [teamLeadId, setTeamLeadId] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listTeamLeadOptions().then((payload) => setLeads(payload.teamLeads)).catch(() => setLeads([]));
  }, []);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await reassignHandover(handoverId, teamLeadId, notes);
      const next = leads.find((lead) => lead.id === teamLeadId);
      onDone(`${traineeName} is now with ${next?.name ?? "the new Team Lead"}.`);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Unable to reassign the handover.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open title="Reassign Team Lead" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm leading-6 text-slate-600">
          {traineeName} is currently with {teamLeadName}. Choose who should take over. The previous Team Lead loses access.
        </p>
        <select value={teamLeadId} onChange={(event) => setTeamLeadId(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <option value="">Choose a Team Lead</option>
          {leads.map((lead) => (
            <option key={lead.id} value={lead.id}>
              {lead.teamName ? `${lead.teamName} · ` : ""}{lead.name}
            </option>
          ))}
        </select>
        <textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Notes (optional)"
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          rows={3}
        />
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded-xl border px-3 py-2 text-sm" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            disabled={busy || !teamLeadId}
            onClick={() => void confirm()}
          >
            {busy ? "Reassigning…" : "Reassign"}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
