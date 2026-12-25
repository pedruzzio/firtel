"use client";

import { useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, inputCls, Modal } from "@/components/shared";

const btnDanger =
  "px-4 py-2.5 text-sm rounded-lg bg-[#B3261E] text-white font-semibold hover:bg-[#8F1D17] disabled:opacity-50";

async function rows(q: PromiseLike<{ data: any; error: any }>) {
  const { data } = await q;
  return data ?? [];
}

// Eksport danych użytkownika do pliku JSON. Plik powstaje w przeglądarce.
// Surowe dane ze Strava są pominięte (warunki API Strava), zostają wyniki zatwierdzone w dzienniku.
export async function exportMyData(userId: string): Promise<string> {
  const mine = `coach_id.eq.${userId},athlete_id.eq.${userId}`;
  const [profile, consents, links, plans, cycles, templates, logs, comments, athleteProfile, personalBests, coachProfile] = await Promise.all([
    rows(supabase.from("profiles").select("*").eq("id", userId)),
    rows(supabase.from("consents").select("kind, version, accepted_at").eq("user_id", userId)),
    rows(supabase.from("coach_athlete_links").select("*").or(mine)),
    rows(supabase.from("training_plans").select("*").or(mine)),
    rows(supabase.from("training_cycles").select("*").or(mine)),
    rows(supabase.from("workout_templates").select("*").eq("coach_id", userId)),
    rows(supabase.from("session_logs").select("*").eq("athlete_id", userId)),
    rows(supabase.from("session_comments").select("*").eq("author_id", userId)),
    rows(supabase.from("athlete_profiles").select("*").eq("athlete_id", userId)),
    rows(supabase.from("personal_bests").select("*").eq("athlete_id", userId)),
    rows(supabase.from("coach_profiles").select("*").eq("coach_id", userId)),
  ]);
  const planIds = (plans as any[]).map((p) => p.id);
  const sessions = planIds.length
    ? await rows(supabase.from("training_sessions").select("*").in("plan_id", planIds))
    : [];
  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      note: "Eksport danych z serwisu Firtel. Surowe dane ze Strava nie są objęte eksportem.",
      profile: profile[0] ?? null,
      consents, links, plans, cycles, templates, sessions,
      athlete_profile: athleteProfile[0] ?? null,
      personal_bests: personalBests,
      coach_profile: coachProfile[0] ?? null,
      session_logs: logs,
      comments_written_by_me: comments,
    },
    null,
    2
  );
}

export default function AccountSection() {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setErr(null);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Brak sesji");
      const json = await exportMyData(data.user.id);
      const blob = new Blob([json], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `firtel-moje-dane-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e: any) {
      setErr("Nie udało się przygotować pliku: " + e.message);
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    setErr(null);
    const { data: sess } = await supabase.auth.getSession();
    if (!sess.session) {
      setBusy(false);
      setErr("Brak sesji. Zaloguj się ponownie.");
      return;
    }
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { Authorization: `Bearer ${sess.session.access_token}` },
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setBusy(false);
      setErr("Nie udało się usunąć konta: " + (j.error ?? res.status));
      return;
    }
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
      <div className="font-bold">Konto i dane</div>
      <div className="flex flex-wrap gap-2">
        <button onClick={download} disabled={busy} className={btnGhost}>Pobierz moje dane</button>
        <button onClick={() => setOpen(true)} className="px-4 py-2.5 text-sm rounded-lg border border-[#E7B9B5] text-[#B3261E] font-semibold">
          Usuń konto
        </button>
      </div>
      <p className="text-xs text-muted">
        <Link href="/regulamin" className="underline">Regulamin</Link> · <Link href="/prywatnosc" className="underline">Polityka prywatności</Link>
      </p>
      {err && !open && <p className="text-sm text-red-700">{err}</p>}
      {open && (
        <Modal title="Usunąć konto?" onClose={() => setOpen(false)}>
          <p className="text-sm text-muted mb-3">
            Konto i wszystkie powiązane dane (plany, wyniki treningów, komentarze, połączenie ze Strava) zostaną trwale usunięte. Tej operacji nie da się cofnąć. Jeśli jesteś trenerem, usunięte zostaną też plany, które utworzyłeś, więc Twoi zawodnicy stracą historię zapisaną w tych planach.
          </p>
          <p className="text-sm mb-2">Aby potwierdzić, wpisz słowo <b>USUŃ</b>:</p>
          <input value={word} onChange={(e) => setWord(e.target.value)} className={`${inputCls} mb-3`} />
          {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{err}</p>}
          <div className="flex gap-2">
            <button onClick={remove} disabled={busy || word.trim().toUpperCase() !== "USUŃ"} className={btnDanger}>
              {busy ? "Usuwam..." : "Usuń konto na stałe"}
            </button>
            <button onClick={() => setOpen(false)} className={btnGhost}>Anuluj</button>
          </div>
        </Modal>
      )}
    </section>
  );
}
