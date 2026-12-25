"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { fmtDate, fmtKm, fmtTime, prettyDate, toISO, typeInfo, WorkoutType } from "@/lib/workout";

type Ev = {
  id: string; title: string; event_date: string; start_time: string | null; place: string | null;
  description: string | null; workout_type: WorkoutType; distance_km: number | null; duration_minutes: number | null;
};
type R = "yes" | "maybe" | "no";

const OPTIONS: { key: R; label: string; on: string }[] = [
  { key: "yes", label: "Biorę udział", on: "#2E7D4F" },
  { key: "maybe", label: "Może", on: "#C26A12" },
  { key: "no", label: "Nie", on: "#B3261E" },
];

export default function AthleteEvents({ meId, enabled, refreshTick, onChanged }: { meId: string; enabled: boolean; refreshTick: number; onChanged: () => void }) {
  const [events, setEvents] = useState<Ev[]>([]);
  const [mine, setMine] = useState<Record<string, R>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) { setEvents([]); return; }
    const today = toISO(new Date());
    const [ev, rs] = await Promise.all([
      supabase.from("group_events")
        .select("id, title, event_date, start_time, place, description, workout_type, distance_km, duration_minutes")
        .eq("cancelled", false).gte("event_date", today).order("event_date").order("start_time").limit(6),
      supabase.from("group_event_responses").select("event_id, response").eq("athlete_id", meId),
    ]);
    setEvents((ev.data ?? []) as Ev[]);
    const m: Record<string, R> = {};
    for (const r of (rs.data ?? []) as { event_id: string; response: R }[]) m[r.event_id] = r.response;
    setMine(m);
  }, [meId, enabled]);
  useEffect(() => { load(); }, [load, refreshTick]);
  // odświeżenie, gdy zawodnik wraca do aplikacji
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [load]);

  async function answer(id: string, r: R) {
    setBusyId(id);
    setError(null);
    const { error: e } = await supabase.rpc("respond_group_event", { p_event: id, p_response: r });
    setBusyId(null);
    if (e) { setError("Nie udało się zapisać odpowiedzi: " + e.message); return; }
    setMine({ ...mine, [id]: r });
    onChanged();
  }

  if (events.length === 0) return null;

  return (
    <section aria-label="Wydarzenia grupowe" className="space-y-2">
      <h2 className="text-sm font-bold uppercase tracking-wide text-muted">Wydarzenia grupowe</h2>
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {events.map((e) => {
        const t = typeInfo(e.workout_type);
        const cur = mine[e.id];
        return (
          <div key={e.id} className="bg-white border border-line rounded-2xl p-4 space-y-2" style={{ boxShadow: `inset 4px 0 0 #6A3F93` }}>
            <div className="text-xs font-semibold" style={{ color: t.color }}>{t.label} · trening grupowy</div>
            <h3 className="text-lg font-bold leading-tight break-words">{e.title}</h3>
            <div className="text-sm text-muted">
              {prettyDate(e.event_date)} ({fmtDate(e.event_date)}){e.start_time ? `, ${fmtTime(e.start_time)}` : ""}{e.place ? ` · ${e.place}` : ""}
              {e.distance_km ? ` · ${fmtKm(e.distance_km)}` : ""}{e.duration_minutes ? ` · ok. ${e.duration_minutes} min` : ""}
            </div>
            {e.description && <p className="text-sm whitespace-pre-line text-[#3A4540]">{e.description}</p>}
            <div className="flex gap-1.5 flex-wrap pt-1" role="group" aria-label="Twoja odpowiedź">
              {OPTIONS.map((o) => (
                <button key={o.key} disabled={busyId === e.id} onClick={() => answer(e.id, o.key)} aria-pressed={cur === o.key}
                  className="px-3.5 py-2 rounded-lg text-sm font-semibold border"
                  style={cur === o.key ? { background: o.on, color: "#fff", borderColor: o.on } : { background: "#fff", color: "#1C2321", borderColor: "#D5D3CA" }}>
                  {o.label}
                </button>
              ))}
            </div>
            {cur === "yes" && <p className="text-xs text-muted">Trening jest już w Twoim kalendarzu.</p>}
            {!cur && <p className="text-xs text-muted">„Biorę udział” doda trening do Twojego kalendarza.</p>}
          </div>
        );
      })}
    </section>
  );
}
