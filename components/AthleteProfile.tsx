"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Label, Modal } from "@/components/shared";
import {
  AthleteProfile, ageFrom, ATHLETE_PROFILE_COLS, daysUntil, DISTANCE_PRESETS, distanceLabel, fmtDuration,
  paceFrom, parseDuration, PersonalBest,
} from "@/lib/profile";
import { DAY_NAMES, fmtDate, toISO } from "@/lib/workout";

const HEALTH_VERSION = "2026-12";

function useProfile(athleteId: string) {
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [pbs, setPbs] = useState<PersonalBest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    const [p, b] = await Promise.all([
      supabase.from("athlete_profiles").select(ATHLETE_PROFILE_COLS).eq("athlete_id", athleteId).maybeSingle(),
      supabase.from("personal_bests").select("id, athlete_id, added_by, distance_m, time_sec, achieved_on, event_name").eq("athlete_id", athleteId).order("distance_m"),
    ]);
    setProfile((p.data as AthleteProfile | null) ?? null);
    setPbs((b.data ?? []) as PersonalBest[]);
    setLoaded(true);
  }, [athleteId]);
  useEffect(() => { load(); }, [load]);
  return { profile, pbs, loaded, load };
}

// ---------- Rekordy życiowe ----------
function PbSection({ athleteId, viewerId, pbs, onChanged, canAdd }: {
  athleteId: string; viewerId: string; pbs: PersonalBest[]; onChanged: () => void; canAdd: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [preset, setPreset] = useState("5000");
  const [custom, setCustom] = useState("");
  const [time, setTime] = useState("");
  const [date, setDate] = useState("");
  const [event, setEvent] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add() {
    const m = preset === "custom" ? Math.round(Number(custom.replace(",", ".")) * 1000) : Number(preset);
    const sec = parseDuration(time);
    if (!(m >= 100)) { setErr("Podaj dystans (w km)."); return; }
    if (sec == null) { setErr("Czas wpisz jako mm:ss albo g:mm:ss, np. 24:30 lub 1:45:10."); return; }
    setBusy(true); setErr(null);
    const { error } = await supabase.from("personal_bests").insert({
      athlete_id: athleteId, added_by: viewerId, distance_m: m, time_sec: sec,
      achieved_on: date || null, event_name: event.trim() || null,
    });
    setBusy(false);
    if (error) { setErr("Nie udało się zapisać: " + error.message); return; }
    setAdding(false); setTime(""); setDate(""); setEvent(""); setCustom("");
    onChanged();
  }
  async function remove(id: string) {
    if (!window.confirm("Usunąć ten rekord?")) return;
    await supabase.from("personal_bests").delete().eq("id", id);
    onChanged();
  }

  return (
    <div className="space-y-2">
      {pbs.length === 0 ? <p className="text-sm text-muted">Brak rekordów.</p> : (
        <ul className="list-none p-0 space-y-1.5">
          {pbs.map((b) => {
            const mine = b.added_by === viewerId;
            const byCoach = b.added_by !== athleteId;
            const canDelete = viewerId === athleteId || mine;
            return (
              <li key={b.id} className="flex items-baseline justify-between gap-2 rounded-lg bg-paper px-3 py-2">
                <div className="min-w-0">
                  <span className="font-semibold">{distanceLabel(b.distance_m)}: {fmtDuration(b.time_sec)}</span>
                  <span className="text-xs text-muted"> · {paceFrom(b.time_sec, b.distance_m / 1000)}</span>
                  <div className="text-xs text-muted">
                    {[b.achieved_on ? fmtDate(b.achieved_on) : null, b.event_name, byCoach ? "wpisał trener" : null].filter(Boolean).join(" · ")}
                  </div>
                </div>
                {canDelete && <button className="text-xs text-muted hover:text-red-700 shrink-0" onClick={() => remove(b.id)}>Usuń</button>}
              </li>
            );
          })}
        </ul>
      )}
      {canAdd && !adding && <button className={btnGhost} onClick={() => setAdding(true)}>+ Dodaj rekord</button>}
      {adding && (
        <div className="rounded-xl border border-line p-3 space-y-2">
          {err && <p className="text-sm text-red-700">{err}</p>}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Dystans</Label>
              <select className={inputCls} value={preset} onChange={(e) => setPreset(e.target.value)}>
                {DISTANCE_PRESETS.map((d) => <option key={d.m} value={d.m}>{d.label}</option>)}
                <option value="custom">Inny (km)</option>
              </select>
            </div>
            <div>
              <Label>Czas (mm:ss lub g:mm:ss)</Label>
              <input className={inputCls} placeholder="24:30" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
            {preset === "custom" && (
              <div className="col-span-2"><Label>Dystans w km</Label><input className={inputCls} inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} /></div>
            )}
            <div><Label>Data (opcjonalnie)</Label><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div><Label>Zawody (opcjonalnie)</Label><input className={inputCls} value={event} onChange={(e) => setEvent(e.target.value)} /></div>
          </div>
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={busy} onClick={add}>Zapisz</button>
            <button className={btnGhost} onClick={() => { setAdding(false); setErr(null); }}>Anuluj</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Podsumowanie profilu (do odczytu) ----------
function Summary({ p, todayISO }: { p: AthleteProfile | null; todayISO: string }) {
  if (!p) return <p className="text-sm text-muted">Profil nie jest jeszcze uzupełniony.</p>;
  const goalDays = p.goal_date ? daysUntil(p.goal_date, todayISO) : null;
  const age = ageFrom(p.birth_year);
  const pace = p.goal_target_sec && p.goal_distance_km ? paceFrom(p.goal_target_sec, p.goal_distance_km) : null;
  const rows: [string, string | null][] = [
    ["Cel", p.goal_name || p.goal_date || p.goal_distance_km
      ? [p.goal_name, p.goal_distance_km ? `${String(p.goal_distance_km).replace(".", ",")} km` : null,
         p.goal_date ? `${fmtDate(p.goal_date)}${goalDays != null && goalDays >= 0 ? ` (za ${goalDays} dni)` : ""}` : null]
          .filter(Boolean).join(" · ") : null],
    ["Docelowy czas", p.goal_target_sec ? `${fmtDuration(p.goal_target_sec)}${pace ? ` (${pace})` : ""}` : null],
    ["Uwagi do celu", p.goal_note],
    ["Dostępność", p.available_days.length || p.availability_note
      ? [p.available_days.length ? [...p.available_days].sort().map((d) => DAY_NAMES[d]).join(", ") : null, p.availability_note].filter(Boolean).join(" · ") : null],
    ["Wiek", age != null ? `${age} lat (rocznik ${p.birth_year})` : null],
    ["Tętno", p.hr_max || p.hr_rest ? [p.hr_max ? `maks. ${p.hr_max}` : null, p.hr_rest ? `spoczynkowe ${p.hr_rest}` : null].filter(Boolean).join(", ") : null],
    ["Waga", p.weight_kg != null ? `${String(p.weight_kg).replace(".", ",")} kg` : null],
    ["Kontuzje i ograniczenia", p.injuries],
  ];
  const shown = rows.filter(([, v]) => v);
  if (shown.length === 0) return <p className="text-sm text-muted">Profil nie jest jeszcze uzupełniony.</p>;
  return (
    <dl className="grid sm:grid-cols-[170px_1fr] gap-x-4 gap-y-1.5 text-sm">
      {shown.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="font-medium whitespace-pre-line break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- Karta dla trenera (odczyt + dodawanie rekordów) ----------
export function AthleteProfileCard({ athleteId, coachId, name }: { athleteId: string; coachId: string; name: string }) {
  const { profile, pbs, loaded, load } = useProfile(athleteId);
  const todayISO = toISO(new Date());
  if (!loaded) return null;
  return (
    <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
      <div>
        <h2 className="font-bold">Profil zawodnika</h2>
        <p className="text-xs text-muted">Wypełnia {name}. Ty możesz dodawać tylko rekordy życiowe, oznaczone jako „wpisał trener”.</p>
      </div>
      <Summary p={profile} todayISO={todayISO} />
      <div>
        <h3 className="text-sm font-bold mb-1">Rekordy życiowe</h3>
        <PbSection athleteId={athleteId} viewerId={coachId} pbs={pbs} onChanged={load} canAdd />
      </div>
    </section>
  );
}

// ---------- Edycja profilu przez zawodnika ----------
type Form = {
  goal_name: string; goal_date: string; goal_preset: string; goal_custom: string; goal_time: string; goal_note: string;
  days: number[]; availability_note: string; birth_year: string; hr_max: string; hr_rest: string;
  consent: boolean; weight: string; injuries: string;
};

function toForm(p: AthleteProfile | null): Form {
  const km = p?.goal_distance_km ?? null;
  const preset = km == null ? "" : DISTANCE_PRESETS.find((d) => Math.abs(d.m / 1000 - km) < 0.01) ? String(DISTANCE_PRESETS.find((d) => Math.abs(d.m / 1000 - km) < 0.01)!.m) : "custom";
  return {
    goal_name: p?.goal_name ?? "", goal_date: p?.goal_date ?? "", goal_preset: preset,
    goal_custom: preset === "custom" && km != null ? String(km).replace(".", ",") : "",
    goal_time: p?.goal_target_sec ? fmtDuration(p.goal_target_sec) : "", goal_note: p?.goal_note ?? "",
    days: p?.available_days ?? [], availability_note: p?.availability_note ?? "",
    birth_year: p?.birth_year?.toString() ?? "", hr_max: p?.hr_max?.toString() ?? "", hr_rest: p?.hr_rest?.toString() ?? "",
    consent: !!p?.health_consent_at, weight: p?.weight_kg?.toString().replace(".", ",") ?? "", injuries: p?.injuries ?? "",
  };
}

export function AthleteProfileSection({ athleteId }: { athleteId: string }) {
  const { profile, pbs, loaded, load } = useProfile(athleteId);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(toForm(null));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const todayISO = toISO(new Date());

  function openForm() { setForm(toForm(profile)); setErr(null); setOpen(true); }

  async function save() {
    const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
    const by = num(form.birth_year), hmax = num(form.hr_max), hrest = num(form.hr_rest), w = num(form.weight);
    const target = form.goal_time.trim() ? parseDuration(form.goal_time) : null;
    if (form.goal_time.trim() && target == null) { setErr("Docelowy czas wpisz jako mm:ss albo g:mm:ss, np. 1:45:00."); return; }
    if (by != null && !(Number.isInteger(by) && by >= 1920 && by <= 2020)) { setErr("Rocznik: wpisz rok, np. 1985."); return; }
    if (hmax != null && !(hmax >= 120 && hmax <= 230)) { setErr("Tętno maksymalne powinno mieścić się w przedziale 120–230."); return; }
    if (hrest != null && !(hrest >= 25 && hrest <= 120)) { setErr("Tętno spoczynkowe powinno mieścić się w przedziale 25–120."); return; }
    if (form.consent && w != null && !(w >= 30 && w <= 250)) { setErr("Waga: wpisz liczbę od 30 do 250 kg."); return; }
    let goalKm: number | null = null;
    if (form.goal_preset === "custom") {
      goalKm = num(form.goal_custom);
      if (goalKm == null || !(goalKm > 0 && goalKm <= 1000)) { setErr("Dystans celu wpisz w km, np. 15."); return; }
    } else if (form.goal_preset) goalKm = Number(form.goal_preset) / 1000;
    setBusy(true); setErr(null);
    const hadConsent = !!profile?.health_consent_at;
    const payload = {
      athlete_id: athleteId,
      goal_name: form.goal_name.trim() || null, goal_date: form.goal_date || null,
      goal_distance_km: goalKm, goal_target_sec: target, goal_note: form.goal_note.trim() || null,
      available_days: form.days, availability_note: form.availability_note.trim() || null,
      birth_year: by, hr_max: hmax, hr_rest: hrest,
      weight_kg: form.consent ? w : null, injuries: form.consent ? form.injuries.trim() || null : null,
      health_consent_at: form.consent ? (profile?.health_consent_at ?? new Date().toISOString()) : null,
    };
    const { error } = await supabase.from("athlete_profiles").upsert(payload, { onConflict: "athlete_id" });
    if (!error && form.consent && !hadConsent) {
      await supabase.from("consents").insert({ user_id: athleteId, kind: "profile_health", version: HEALTH_VERSION });
    }
    setBusy(false);
    if (error) { setErr("Nie udało się zapisać: " + error.message); return; }
    setOpen(false);
    setNotice(!form.consent && hadConsent ? "Zapisane. Wycofana zgoda: waga i kontuzje zostały usunięte." : "Profil zapisany.");
    await load();
  }

  if (!loaded) return null;
  return (
    <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="font-bold">Mój profil</div>
          <p className="text-xs text-muted">Wszystko jest opcjonalne. Widzi to Ty i Twój trener.</p>
        </div>
        <button className={btnGhost} onClick={openForm}>Edytuj</button>
      </div>
      {notice && <div className="rounded-lg bg-brand-50 text-brand-700 text-sm px-3 py-2">{notice}</div>}
      <Summary p={profile} todayISO={todayISO} />
      <div>
        <div className="text-sm font-bold mb-1">Rekordy życiowe</div>
        <PbSection athleteId={athleteId} viewerId={athleteId} pbs={pbs} onChanged={load} canAdd />
      </div>

      {open && (
        <Modal title="Mój profil" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}

            <fieldset className="space-y-2">
              <legend className="font-bold text-sm">Główny cel</legend>
              <div><Label>Nazwa (np. zawody)</Label><input className={inputCls} value={form.goal_name} onChange={(e) => setForm({ ...form, goal_name: e.target.value })} placeholder="np. Półmaraton Poznań" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><Label>Data</Label><input type="date" className={inputCls} value={form.goal_date} onChange={(e) => setForm({ ...form, goal_date: e.target.value })} /></div>
                <div>
                  <Label>Dystans</Label>
                  <select className={inputCls} value={form.goal_preset} onChange={(e) => setForm({ ...form, goal_preset: e.target.value })}>
                    <option value="">Nie podaję</option>
                    {DISTANCE_PRESETS.map((d) => <option key={d.m} value={d.m}>{d.label}</option>)}
                    <option value="custom">Inny (km)</option>
                  </select>
                </div>
                {form.goal_preset === "custom" && <div className="col-span-2"><Label>Dystans w km</Label><input className={inputCls} inputMode="decimal" value={form.goal_custom} onChange={(e) => setForm({ ...form, goal_custom: e.target.value })} /></div>}
                <div className="col-span-2"><Label>Docelowy czas (g:mm:ss)</Label><input className={inputCls} placeholder="1:45:00" value={form.goal_time} onChange={(e) => setForm({ ...form, goal_time: e.target.value })} /></div>
              </div>
              <div><Label>Uwagi do celu</Label><textarea className={inputCls} rows={2} value={form.goal_note} onChange={(e) => setForm({ ...form, goal_note: e.target.value })} /></div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="font-bold text-sm">Dostępność do treningów</legend>
              <div className="flex gap-1.5 flex-wrap">
                {DAY_NAMES.map((n, i) => {
                  const on = form.days.includes(i);
                  return (
                    <button type="button" key={n} aria-pressed={on} onClick={() => setForm({ ...form, days: on ? form.days.filter((d) => d !== i) : [...form.days, i].sort() })}
                      className={`w-11 py-2 rounded-lg text-sm font-semibold border ${on ? "bg-brand-600 text-white border-brand-600" : "bg-white text-muted border-[#D5D3CA]"}`}>{n}</button>
                  );
                })}
              </div>
              <div><Label>Uwagi (np. godziny, maks. liczba treningów)</Label><textarea className={inputCls} rows={2} value={form.availability_note} onChange={(e) => setForm({ ...form, availability_note: e.target.value })} /></div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="font-bold text-sm">Dane o sobie</legend>
              <div className="grid grid-cols-3 gap-2">
                <div><Label>Rocznik</Label><input className={inputCls} inputMode="numeric" value={form.birth_year} onChange={(e) => setForm({ ...form, birth_year: e.target.value })} placeholder="1985" /></div>
                <div><Label>Tętno maks.</Label><input className={inputCls} inputMode="numeric" value={form.hr_max} onChange={(e) => setForm({ ...form, hr_max: e.target.value })} /></div>
                <div><Label>Tętno spocz.</Label><input className={inputCls} inputMode="numeric" value={form.hr_rest} onChange={(e) => setForm({ ...form, hr_rest: e.target.value })} /></div>
              </div>
            </fieldset>

            <fieldset className="space-y-2 rounded-xl border border-line p-3">
              <legend className="font-bold text-sm px-1">Dane o zdrowiu (opcjonalnie)</legend>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1 accent-[#0E6B5B]" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                <span>Zgadzam się na zapisanie w profilu mojej wagi oraz informacji o kontuzjach i ograniczeniach i na udostępnienie ich mojemu trenerowi, aby mógł dopasować plan. Zgodę mogę wycofać w każdej chwili, odznaczając to pole. Wtedy te dane zostaną usunięte.</span>
              </label>
              {form.consent && (
                <div className="space-y-2">
                  <div><Label>Waga (kg)</Label><input className={inputCls} inputMode="decimal" value={form.weight} onChange={(e) => setForm({ ...form, weight: e.target.value })} /></div>
                  <div><Label>Kontuzje i ograniczenia</Label><textarea className={inputCls} rows={3} value={form.injuries} onChange={(e) => setForm({ ...form, injuries: e.target.value })} placeholder="np. wrażliwe kolano, unikam długich zbiegów" /></div>
                </div>
              )}
              {!form.consent && profile?.health_consent_at && <p className="text-xs text-[#8A4F05]">Po zapisie waga i kontuzje zostaną trwale usunięte.</p>}
            </fieldset>

            <div className="flex gap-2">
              <button className={btnPrimary} disabled={busy} onClick={save}>Zapisz</button>
              <button className={btnGhost} onClick={() => setOpen(false)}>Anuluj</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
