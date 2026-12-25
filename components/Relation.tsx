"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Modal } from "@/components/shared";

const btnDanger =
  "px-4 py-2.5 text-sm rounded-lg bg-[#B3261E] text-white font-semibold hover:bg-[#8F1D17] disabled:opacity-50";

// Zakończenie współpracy (po stronie trenera lub zawodnika). Dane i historia zostają w bazie,
// ale trener traci dostęp do planu zawodnika.
export async function endRelation(coachId: string, athleteId: string): Promise<string | null> {
  const { error } = await supabase
    .from("coach_athlete_links")
    .update({ status: "ended" })
    .eq("coach_id", coachId)
    .eq("athlete_id", athleteId)
    .eq("status", "active");
  return error ? error.message : null;
}

export function EndRelationButton({
  coachId, athleteId, label, title, text, onEnded, className,
}: {
  coachId: string;
  athleteId: string;
  label: string;
  title: string;
  text: string;
  onEnded: () => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setErr(null);
    const e = await endRelation(coachId, athleteId);
    setBusy(false);
    if (e) {
      setErr("Nie udało się zakończyć współpracy: " + e);
      return;
    }
    setOpen(false);
    onEnded();
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={className ?? "text-sm text-[#B3261E] font-semibold"}>
        {label}
      </button>
      {open && (
        <Modal title={title} onClose={() => setOpen(false)}>
          <p className="text-sm text-muted mb-4">{text}</p>
          {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{err}</p>}
          <div className="flex gap-2">
            <button onClick={confirm} disabled={busy} className={btnDanger}>
              {busy ? "Kończę..." : "Zakończ współpracę"}
            </button>
            <button onClick={() => setOpen(false)} className={btnGhost}>Anuluj</button>
          </div>
        </Modal>
      )}
    </>
  );
}

// Dołączenie zawodnika do (nowego) trenera po kodzie zaproszenia.
export function JoinCoach({ athleteId, onJoined }: { athleteId: string; onJoined: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function join() {
    setErr(null);
    if (code.trim().length !== 6) {
      setErr("Kod zaproszenia ma 6 znaków.");
      return;
    }
    setBusy(true);
    const { data: coach } = await supabase
      .from("profiles").select("id").eq("role", "coach").eq("invite_code", code.trim().toUpperCase()).maybeSingle();
    if (!coach) {
      setBusy(false);
      setErr("Nie znaleziono trenera z takim kodem.");
      return;
    }
    const { data: existing } = await supabase
      .from("coach_athlete_links").select("id").eq("coach_id", coach.id).eq("athlete_id", athleteId).maybeSingle();
    const res = existing
      ? await supabase.from("coach_athlete_links").update({ status: "active" }).eq("id", existing.id)
      : await supabase.from("coach_athlete_links").insert({ coach_id: coach.id, athlete_id: athleteId, status: "active" });
    setBusy(false);
    if (res.error) {
      setErr("Nie udało się połączyć z trenerem: " + res.error.message);
      return;
    }
    onJoined();
  }

  return (
    <div className="space-y-2">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        maxLength={6}
        placeholder="Kod zaproszenia, np. A7K9QZ"
        className={`${inputCls} uppercase tracking-widest`}
      />
      {err && <p className="text-sm text-red-700">{err}</p>}
      <button onClick={join} disabled={busy} className={btnPrimary}>
        {busy ? "Łączę..." : "Dołącz do trenera"}
      </button>
    </div>
  );
}
