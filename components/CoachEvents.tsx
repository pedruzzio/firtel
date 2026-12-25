"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Label, Modal } from "@/components/shared";
import { fmtDate, fmtKm, fmtTime, prettyDate, toISO, typeInfo, WORKOUT_TYPES, WorkoutType } from "@/lib/workout";

type Ev = {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  place: string | null;
  description: string | null;
  workout_type: WorkoutType;
  distance_km: number | null;
  duration_minutes: number | null;
  cancelled: boolean;
};
type Resp = { event_id: string; athlete_id: string; response: "yes" | "maybe" | "no" };
type Athlete = { id: string; first_name: string | null; last_name: string | null };
type Form = {
  id?: string; title: string; date: string; time: string; place: string; description: string;
  type: WorkoutType; distance: string; duration: string;
};

const COLS = "id, title, event_date, start_time, place, description, workout_type, distance_km, duration_minutes, cancelled";
const emptyForm = (): Form => ({ title: "", date: "", time: "", place: "", description: "", type: "easy", distance: "", duration: "" });
const nm = (a: Athlete) => [a.first_name, a.last_name].filter(Boolean).join(" ") || "Zawodnik";

export default function CoachEvents({ coachId, athletes }: { coachId: string; athletes: Athlete[] }) {
  const todayISO = toISO(new Date());
  const [events, setEvents] = useState<Ev[]>([]);
  const [resps, setResps] = useState<Resp[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [past, setPast] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [ev, rs] = await Promise.all([
      supabase.from("group_events").select(COLS).eq("coach_id", coachId).order("event_date", { ascending: true }).order("start_time", { ascending: true }),
      supabase.from("group_event_responses").select("event_id, athlete_id, response"),
    ]);
    setEvents((ev.data ?? []) as Ev[]);
    setResps((rs.data ?? []) as Resp[]);
    setLoaded(true);
  }, [coachId]);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const list = events.filter((e) => (past ? e.event_date < todayISO : e.event_date >= todayISO));
    return past ? [...list].reverse() : list;
  }, [events, past, todayISO]);

  function openForm(e?: Ev) {
    setError(null);
    setForm(e ? {
      id: e.id, title: e.title, date: e.event_date, time: fmtTime(e.start_time), place: e.place ?? "", description: e.description ?? "",
      type: e.workout_type, distance: e.distance_km?.toString() ?? "", duration: e.duration_minutes?.toString() ?? "",
    } : emptyForm());
  }

  async function save() {
    if (!form) return;
    if (!form.title.trim()) { setError("Podaj nazwę wydarzenia."); return; }
    if (!form.date) { setError("Podaj datę."); return; }
    const dist = form.distance.trim() ? Number(form.distance.replace(",", ".")) : null;
    const dur = form.duration.trim() ? Number(form.duration) : null;
    if ((dist != null && !(dist >= 0)) || (dur != null && !(dur >= 0))) { setError("Dystans i czas muszą być liczbami."); return; }
    setBusy(true);
    setError(null);
    const payload = {
      title: form.title.trim(), event_date: form.date, start_time: form.time || null,
      place: form.place.trim() || null, description: form.description.trim() || null,
      workout_type: form.type, distance_km: dist, duration_minutes: dur,
    };
    const res = form.id
      ? await supabase.from("group_events").update({ ...payload, updated_at: new Date().toISOString() }).eq("id", form.id)
      : await supabase.from("group_events").insert({ ...payload, coach_id: coachId });
    setBusy(false);
    if (res.error) { setError("Nie udało się zapisać: " + res.error.message); return; }
    setNotice(form.id
      ? "Zapisane. Zawodnicy, którzy biorą udział, mają treningi zaktualizowane, a pozostali dostali powiadomienie."
      : "Wydarzenie dodane. Wszyscy Twoi zawodnicy dostali powiadomienie z zaproszeniem.");
    setForm(null);
    await load();
  }

  async function cancel(e: Ev) {
    if (!window.confirm(`Odwołać wydarzenie „${e.title}”? Zawodnicy dostaną powiadomienie, a treningi bez wpisanego wyniku znikną z ich planów.`)) return;
    const { error: er } = await supabase.from("group_events").update({ cancelled: true, updated_at: new Date().toISOString() }).eq("id", e.id);
    if (er) { setError("Nie udało się odwołać: " + er.message); return; }
    setNotice("Wydarzenie odwołane.");
    await load();
  }

  async function remove(e: Ev) {
    if (!window.confirm(`Usunąć „${e.title}” z listy? Tego nie można cofnąć. Treningi zawodników, które już z niego powstały, zostaną w ich planach jako zwykłe.`)) return;
    const { error: er } = await supabase.from("group_events").delete().eq("id", e.id);
    if (er) { setError("Nie udało się usunąć: " + er.message); return; }
    await load();
  }

  return (
    <div className="space-y-4 max-w-3xl">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Wydarzenia grupowe</h1>
          <p className="text-sm text-muted">Wspólne treningi dla wszystkich Twoich zawodników. Każdy odpowiada „Biorę udział”, „Może” albo „Nie”.</p>
        </div>
        <button className={btnPrimary} onClick={() => openForm()}>+ Nowe wydarzenie</button>
      </header>

      {notice && <div className="rounded-lg bg-brand-50 text-brand-700 text-sm px-3 py-2 flex justify-between gap-2"><span>{notice}</span><button onClick={() => setNotice(null)} aria-label="Zamknij">×</button></div>}
      {error && !form && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}

      <div className="flex gap-1.5">
        {([[false, "Nadchodzące"], [true, "Minione"]] as const).map(([k, label]) => (
          <button key={label} onClick={() => setPast(k)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${past === k ? "bg-brand-50 text-brand-600" : "bg-paper text-muted"}`}>{label}</button>
        ))}
      </div>

      {!loaded ? <p className="text-muted text-sm">Ładuję…</p> : shown.length === 0 ? (
        <div className="bg-white border border-line rounded-2xl p-5 text-sm text-muted">
          {past ? "Brak minionych wydarzeń." : "Nie masz zaplanowanych wydarzeń. Dodaj pierwsze, np. wspólny długi bieg w niedzielę, a zawodnicy dostaną zaproszenie."}
        </div>
      ) : shown.map((e) => {
        const t = typeInfo(e.workout_type);
        const mine = resps.filter((r) => r.event_id === e.id);
        const by = (k: Resp["response"]) => athletes.filter((a) => mine.some((r) => r.athlete_id === a.id && r.response === k));
        const answered = new Set(mine.map((r) => r.athlete_id));
        const none = athletes.filter((a) => !answered.has(a.id));
        const groups: { label: string; list: Athlete[]; color: string }[] = [
          { label: "Biorę udział", list: by("yes"), color: "#2E7D4F" },
          { label: "Może", list: by("maybe"), color: "#C26A12" },
          { label: "Nie", list: by("no"), color: "#B3261E" },
          { label: "Bez odpowiedzi", list: none, color: "#5E6A65" },
        ];
        return (
          <section key={e.id} className="bg-white border border-line rounded-2xl p-4 space-y-3" style={{ boxShadow: `inset 4px 0 0 ${t.color}`, opacity: e.cancelled ? 0.7 : 1 }}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="text-xs font-semibold" style={{ color: t.color }}>
                  {t.label}{e.cancelled && <span className="ml-2 text-[10px] font-bold uppercase text-[#B3261E] bg-[#FBE3E1] rounded px-1.5 py-0.5">Odwołane</span>}
                </div>
                <h2 className="text-lg font-bold leading-tight break-words">{e.title}</h2>
                <div className="text-sm text-muted">
                  {prettyDate(e.event_date)} ({fmtDate(e.event_date)}){e.start_time ? `, ${fmtTime(e.start_time)}` : ""}{e.place ? ` · ${e.place}` : ""}
                  {e.distance_km ? ` · ${fmtKm(e.distance_km)}` : ""}{e.duration_minutes ? ` · ${e.duration_minutes} min` : ""}
                </div>
                {e.description && <p className="text-sm mt-1 whitespace-pre-line">{e.description}</p>}
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {!e.cancelled && <button className={btnGhost} onClick={() => openForm(e)}>Edytuj</button>}
                {!e.cancelled && !past && <button className={btnGhost} onClick={() => cancel(e)}>Odwołaj</button>}
                {(e.cancelled || past) && <button className={btnGhost} onClick={() => remove(e)}>Usuń</button>}
              </div>
            </div>
            {!e.cancelled && athletes.length > 0 && (
              <div className="grid sm:grid-cols-2 gap-2">
                {groups.map((g) => (
                  <div key={g.label} className="rounded-lg bg-paper px-3 py-2">
                    <div className="text-xs font-bold" style={{ color: g.color }}>{g.label} ({g.list.length})</div>
                    <div className="text-sm break-words">{g.list.length ? g.list.map(nm).join(", ") : <span className="text-muted">–</span>}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}

      {form && (
        <Modal title={form.id ? "Edytuj wydarzenie" : "Nowe wydarzenie"} onClose={() => setForm(null)}>
          <div className="space-y-3">
            {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
            <div><Label>Nazwa</Label><input className={inputCls} placeholder="np. Wspólny długi bieg" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Data</Label><input type="date" className={inputCls} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
              <div><Label>Godzina (opcjonalnie)</Label><input type="time" className={inputCls} value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></div>
            </div>
            <div><Label>Miejsce</Label><input className={inputCls} placeholder="np. Park Cytadela, przy fontannie" value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} /></div>
            <div>
              <Label>Rodzaj treningu</Label>
              <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as WorkoutType })}>
                {WORKOUT_TYPES.filter((t) => t.value !== "rest").map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Dystans (km, opcjonalnie)</Label><input className={inputCls} inputMode="decimal" value={form.distance} onChange={(e) => setForm({ ...form, distance: e.target.value })} /></div>
              <div><Label>Czas (min, opcjonalnie)</Label><input className={inputCls} inputMode="numeric" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} /></div>
            </div>
            <div><Label>Opis dla zawodników</Label><textarea className={inputCls} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <p className="text-xs text-muted">{form.id ? "Zmiany trafią do treningów zawodników, którzy już biorą udział." : "Wszyscy Twoi zawodnicy dostaną powiadomienie. Trening pojawi się w planie tych, którzy klikną „Biorę udział”."}</p>
            <div className="flex gap-2">
              <button className={btnPrimary} disabled={busy} onClick={save}>{form.id ? "Zapisz" : "Dodaj i powiadom"}</button>
              <button className={btnGhost} onClick={() => setForm(null)}>Anuluj</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
