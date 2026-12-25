"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Label } from "@/components/shared";
import { PlanSettings, plannedLoad } from "@/lib/planning";
import StepsBuilder from "@/components/StepsBuilder";
import { autoTitle, buildWeek, qualityForWeek, QualityMode, suggestQualityDow, weeklyVolumes } from "@/lib/wizard";
import {
  addDays, DAY_NAMES, fmtDate, fmtDay, fmtKm, fromISO, Session, startOfWeek, Template, toISO, typeInfo, WORKOUT_TYPES, WorkoutType,
} from "@/lib/workout";

type Cell = {
  type: WorkoutType;
  km: number | null;
  title: string | null; // null = tytuł generowany z rodzaju i dystansu
  description: string | null;
  duration: number | null;
};
type Week = { monday: Date; light: boolean; cells: (Cell | null)[] };

const STEPS = ["Zakres", "Struktura tygodnia", "Wolumen", "Treningi", "Podgląd i zapis"];

function asSession(c: Cell): Session {
  return {
    id: "", plan_id: "", session_date: "", title: "", description: null,
    planned_distance_km: c.km, planned_duration_minutes: c.duration, workout_type: c.type,
  };
}

function weekStats(w: Week, st: PlanSettings) {
  let km = 0, min = 0, load = 0;
  for (const c of w.cells) {
    if (!c) continue;
    const s = asSession(c);
    if (c.type !== "rest") km += c.km ?? 0;
    const m = c.type === "rest" ? 0 : c.duration ?? (c.km ? c.km * st.pace : 0);
    min += m;
    load += plannedLoad(s, st);
  }
  return { km, min: Math.round(min), load };
}

export default function PlanWizard({
  coachId,
  athlete,
  planId,
  templates,
  settings,
  baselineKm,
  baselineLoad,
  initialMonday,
  onClose,
  onDone,
}: {
  coachId: string;
  athlete: { id: string; first_name: string | null };
  planId: string;
  templates: Template[];
  settings: PlanSettings;
  baselineKm: number | null;
  baselineLoad: number | null;
  initialMonday: Date;
  onClose: () => void;
  onDone: (msg: string, firstMonday: Date) => Promise<void> | void;
}) {
  const [step, setStep] = useState(0);

  // 1. zakres
  const [start, setStart] = useState(toISO(initialMonday));
  const [mode, setMode] = useState<"weeks" | "race">("weeks");
  const [weeksN, setWeeksN] = useState("4");
  const [raceDate, setRaceDate] = useState("");
  const [raceName, setRaceName] = useState("");

  // 2. struktura
  const [days, setDays] = useState<boolean[]>([false, true, false, true, false, true, true]);
  const [longDow, setLongDow] = useState(6);
  const [qualityDow, setQualityDow] = useState<number>(3);
  const [qualityMode, setQualityMode] = useState<QualityMode>("alternate");

  // 3. wolumen
  const [startKm, setStartKm] = useState(baselineKm ? String(Math.round(baselineKm)) : "30");
  const [progression, setProgression] = useState("7");
  const [lightEvery, setLightEvery] = useState("4");
  const [lightPct, setLightPct] = useState("25");
  const [capKm, setCapKm] = useState("");

  // 4-5
  const [weeks, setWeeks] = useState<Week[] | null>(null);
  const [skipOccupied, setSkipOccupied] = useState(true);
  const [occupied, setOccupied] = useState<Set<string>>(new Set());
  const [addCycle, setAddCycle] = useState(false);
  const [cycleName, setCycleName] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflicts, setConflicts] = useState<{ cycles: { name: string; start_date: string; end_date: string }[]; sessions: number } | null>(null);
  const [availHint, setAvailHint] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ wi: number; di: number; cell: Cell } | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const startMonday = useMemo(() => (start ? startOfWeek(fromISO(start)) : null), [start]);
  const trainingDays = days.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);

  const weekCount = useMemo(() => {
    if (!startMonday) return 0;
    if (mode === "weeks") return Math.min(24, Math.max(1, Math.round(Number(weeksN) || 0)));
    if (!raceDate) return 0;
    const diff = Math.floor((fromISO(raceDate).getTime() - startMonday.getTime()) / 86400000);
    return diff < 0 ? 0 : Math.min(24, Math.floor(diff / 7) + 1);
  }, [startMonday, mode, weeksN, raceDate]);

  // Dostępność zadeklarowana przez zawodnika w profilu: podpowiada dni treningowe.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("athlete_profiles").select("available_days, availability_note").eq("athlete_id", athlete.id).maybeSingle();
      const ad = ((data as any)?.available_days ?? []) as number[];
      if (cancelled || ad.length === 0) return;
      const sorted = [...ad].sort();
      setDays(DAY_NAMES.map((_, i) => sorted.includes(i)));
      const lng = sorted.includes(6) ? 6 : sorted[sorted.length - 1];
      setLongDow(lng);
      const q = suggestQualityDow(sorted, lng);
      if (q != null) setQualityDow(q);
      setAvailHint(`Dni treningowe ustawione według dostępności, którą ${athlete.first_name ?? "zawodnik"} podał w profilu: ${sorted.map((d) => DAY_NAMES[d]).join(", ")}${(data as any)?.availability_note ? `. Uwagi: ${(data as any).availability_note}` : ""}.`);
    })();
    return () => { cancelled = true; };
  }, [athlete.id, athlete.first_name]);

  // Kolizje z już istniejącymi cyklami i treningami w wybranym okresie.
  const rangeFrom = startMonday && weekCount > 0 ? toISO(startMonday) : null;
  const rangeTo = startMonday && weekCount > 0 ? toISO(addDays(startMonday, 7 * weekCount - 1)) : null;
  useEffect(() => {
    if (!rangeFrom || !rangeTo) { setConflicts(null); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const [cy, se] = await Promise.all([
        supabase.from("training_cycles").select("name, start_date, end_date").eq("athlete_id", athlete.id).lte("start_date", rangeTo).gte("end_date", rangeFrom).order("start_date"),
        supabase.from("training_sessions").select("id", { count: "exact", head: true }).eq("plan_id", planId).gte("session_date", rangeFrom).lte("session_date", rangeTo),
      ]);
      if (!cancelled) setConflicts({ cycles: (cy.data ?? []) as any[], sessions: se.count ?? 0 });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [rangeFrom, rangeTo, athlete.id, planId]);

  function validate(s: number): string | null {
    if (s === 0) {
      if (!startMonday) return "Wybierz datę początku.";
      if (mode === "weeks" && !(Number(weeksN) >= 1)) return "Podaj liczbę tygodni (1–24).";
      if (mode === "race") {
        if (!raceDate) return "Podaj datę startu.";
        if (weekCount === 0) return "Data startu musi być po początku planu.";
      }
    }
    if (s === 1) {
      if (trainingDays.length === 0) return "Zaznacz przynajmniej jeden dzień treningowy.";
      if (!days[longDow]) return "Dzień długiego biegu musi być dniem treningowym.";
    }
    if (s === 2) {
      if (!(Number(startKm.replace(",", ".")) > 0)) return "Podaj tygodniowy kilometraż na start.";
    }
    return null;
  }

  function generate() {
    if (!startMonday) return;
    const vols = weeklyVolumes({
      weeks: weekCount,
      startKm: Number(startKm.replace(",", ".")),
      progressionPct: Math.max(0, Number(progression.replace(",", ".")) || 0),
      lightEvery: Number(lightEvery) || 0,
      lightPct: Math.max(0, Math.min(60, Number(lightPct.replace(",", ".")) || 0)),
      capKm: capKm.trim() ? Number(capKm.replace(",", ".")) : null,
      lightLast: mode === "race",
    });
    const qd = days[qualityDow] && qualityDow !== longDow ? qualityDow : suggestQualityDow(trainingDays, longDow);
    const out: Week[] = vols.map((v, i) => {
      const monday = addDays(startMonday, 7 * i);
      const built = buildWeek(v.km, trainingDays, longDow, qd, qualityForWeek(qualityMode, i));
      const cells: (Cell | null)[] = built.map((c) => (c ? { type: c.type, km: c.km, title: null, description: null, duration: null } : null));
      return { monday, light: v.light, cells };
    });
    if (mode === "race" && raceDate) {
      const last = out[out.length - 1];
      const rd = fromISO(raceDate);
      const dow = Math.round((rd.getTime() - last.monday.getTime()) / 86400000);
      if (dow >= 0 && dow <= 6) {
        for (let d = dow; d < 7; d++) last.cells[d] = null;
        last.cells[dow] = { type: "race", km: null, title: raceName.trim() || "Zawody", description: null, duration: null };
      }
    }
    setWeeks(out);
  }

  async function loadOccupied() {
    if (!startMonday || !weeks) return;
    const from = toISO(startMonday);
    const to = toISO(addDays(weeks[weeks.length - 1].monday, 6));
    const { data } = await supabase.from("training_sessions").select("session_date").eq("plan_id", planId).gte("session_date", from).lte("session_date", to);
    setOccupied(new Set((data ?? []).map((r: any) => r.session_date as string)));
  }

  async function next() {
    const v = validate(step);
    if (v) { setErr(v); return; }
    setErr(null);
    if (step === 2) generate();
    if (step === 3) await loadOccupied();
    setStep(step + 1);
  }

  function updateCell(wi: number, di: number, cell: Cell | null) {
    setWeeks((prev) => prev && prev.map((w, i) => (i !== wi ? w : { ...w, cells: w.cells.map((c, j) => (j === di ? cell : c)) })));
  }

  function pickKind(wi: number, di: number, value: string, cur: Cell) {
    if (value.startsWith("t:")) {
      updateCell(wi, di, { ...cur, type: value.slice(2) as WorkoutType, title: null, description: null, duration: null });
    } else if (value.startsWith("tpl:")) {
      const t = templates.find((x) => x.id === value.slice(4));
      if (t) updateCell(wi, di, { type: t.workout_type, km: t.distance_km ?? cur.km, title: t.name, description: t.description, duration: t.duration_minutes });
    }
  }

  const rows = useMemo(() => {
    if (!weeks) return [];
    const out: { date: string; cell: Cell }[] = [];
    for (const w of weeks) {
      w.cells.forEach((c, d) => {
        if (!c) return;
        const date = toISO(addDays(w.monday, d));
        if (skipOccupied && occupied.has(date)) return;
        out.push({ date, cell: c });
      });
    }
    return out;
  }, [weeks, skipOccupied, occupied]);

  async function save(publish: boolean) {
    if (!weeks || rows.length === 0) return;
    setBusy(true);
    setErr(null);
    const payload = rows.map(({ date, cell }) => ({
      plan_id: planId,
      session_date: date,
      title: cell.title ?? autoTitle(cell.type, cell.km),
      description: cell.description,
      planned_distance_km: cell.km,
      planned_duration_minutes: cell.duration,
      workout_type: cell.type,
      published: publish,
    }));
    for (let i = 0; i < payload.length; i += 80) {
      const { error } = await supabase.from("training_sessions").insert(payload.slice(i, i + 80));
      if (error) { setBusy(false); setErr("Nie udało się zapisać planu: " + error.message + (i > 0 ? " (część treningów mogła już zostać dodana, sprawdź kalendarz)" : "")); return; }
    }
    if (addCycle && cycleName.trim()) {
      await supabase.from("training_cycles").insert({
        coach_id: coachId, athlete_id: athlete.id, name: cycleName.trim(), color: "blue",
        start_date: toISO(weeks[0].monday), end_date: toISO(addDays(weeks[weeks.length - 1].monday, 6)),
      });
    }
    setBusy(false);
    await onDone(
      publish
        ? `Plan zapisany i opublikowany: ${payload.length} treningów. ${athlete.first_name ?? "Zawodnik"} dostał jedno powiadomienie o zmianach w planie.`
        : `Plan zapisany jako szkice: ${payload.length} treningów. Zawodnik zobaczy je po opublikowaniu.`,
      weeks[0].monday
    );
    onClose();
  }

  // statystyki do panelu na żywo
  const stats = useMemo(() => (weeks ? weeks.map((w) => weekStats(w, settings)) : []), [weeks, settings]);
  const maxLoad = Math.max(1, ...stats.map((s) => s.load));
  const maxKm = Math.max(1, ...stats.map((s) => s.km));

  const conflictBanner = conflicts && (conflicts.cycles.length > 0 || conflicts.sessions > 0) && (
    <div role="alert" className="rounded-xl bg-[#FBEBCF] text-[#8A4F05] text-sm px-3 py-2.5 space-y-1">
      <div className="font-bold">Uwaga: w tym okresie {athlete.first_name} ma już rozpisane dane</div>
      {conflicts.cycles.length > 0 && (
        <div>
          Cykle: {conflicts.cycles.map((c) => `${c.name} (${fmtDate(c.start_date)}–${fmtDate(c.end_date)})`).join(", ")}.
        </div>
      )}
      {conflicts.sessions > 0 && <div>Treningi: {conflicts.sessions} już zaplanowanych w tym okresie.</div>}
      <div className="text-xs">To tylko informacja, możesz kontynuować. Nowe treningi dojdą obok istniejących (w kroku „Podgląd” możesz pominąć zajęte dni), a cykle się nie nadpiszą.</div>
    </div>
  );

  const live = weeks && (
    <aside className="lg:sticky lg:top-0 space-y-3 bg-paper border border-line rounded-xl p-3 self-start">
      <div className="text-sm font-bold">Obciążenie na żywo</div>
      <div className="space-y-1.5">
        {weeks.map((w, i) => {
          const s = stats[i];
          const prev = i === 0 ? baselineLoad : stats[i - 1].load;
          const delta = prev && s.load > 0 ? Math.round((s.load / prev - 1) * 100) : null;
          const warn = delta != null && delta > settings.threshold && !w.light;
          return (
            <div key={i} className="text-xs">
              <div className="flex justify-between gap-2">
                <span className="font-semibold">Tydz. {i + 1}{w.light ? " (lżejszy)" : ""}</span>
                <span>{fmtKm(s.km)} · ~{s.load.toLocaleString("pl-PL")}</span>
              </div>
              <div className="h-2 rounded bg-white border border-line overflow-hidden">
                <div style={{ width: `${(s.km / maxKm) * 100}%`, background: warn ? "#C26A12" : w.light ? "#9AA39E" : "#0E6B5B" }} className="h-full" />
              </div>
              {delta != null && (
                <div style={{ color: warn ? "#9C5A06" : "#5E6A65" }}>
                  {delta >= 0 ? "+" : ""}{delta}% obciążenia wobec {i === 0 ? "średniej z ostatnich tygodni" : "poprzedniego tygodnia"}{warn ? " ⚠" : ""}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-muted">Słupki to kilometry, liczba po „~” to szacowane obciążenie (czas × założone RPE). Ostrzeżenie od {settings.threshold}% wzrostu, z pominięciem tygodni lżejszych.</p>
    </aside>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Kreator planu"
        className="bg-white w-full max-w-6xl rounded-2xl p-4 sm:p-5 max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-bold">Kreator planu: {athlete.first_name}</h2>
          <button onClick={onClose} aria-label="Zamknij" className="text-muted text-2xl leading-none px-2">×</button>
        </div>
        <ol className="flex flex-wrap gap-1.5 mb-4 list-none p-0">
          {STEPS.map((s, i) => (
            <li key={s} className={`text-xs font-semibold px-2.5 py-1 rounded-full ${i === step ? "bg-brand-600 text-white" : i < step ? "bg-brand-50 text-brand-600" : "bg-paper text-muted"}`}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>
        {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{err}</p>}

        {step === 0 && (
          <div className="space-y-4 max-w-xl">
            <p className="text-sm text-muted">Kreator proponuje plan, a Ty poprawiasz go przed zapisaniem. Nic nie trafi do zawodnika, dopóki nie klikniesz „Zapisz i opublikuj”.</p>
            <div>
              <Label>Początek planu (dowolny dzień, plan zacznie się od poniedziałku tego tygodnia)</Label>
              <input type="date" className={inputCls} value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="flex gap-1.5">
              {([["weeks", "Na liczbę tygodni"], ["race", "Do startu"]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setMode(k)} className={`flex-1 py-1.5 rounded-lg text-sm font-semibold ${mode === k ? "bg-brand-50 text-brand-600" : "bg-paper text-muted"}`}>{label}</button>
              ))}
            </div>
            {mode === "weeks" ? (
              <div>
                <Label>Liczba tygodni (1–24)</Label>
                <div className="flex gap-1.5 flex-wrap mb-2">
                  {[1, 4, 8, 12].map((n) => (
                    <button key={n} onClick={() => setWeeksN(String(n))} className={`${btnGhost} !py-1.5`}>{n}</button>
                  ))}
                </div>
                <input className={inputCls} inputMode="numeric" value={weeksN} onChange={(e) => setWeeksN(e.target.value)} />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Data startu</Label>
                  <input type="date" className={inputCls} value={raceDate} onChange={(e) => setRaceDate(e.target.value)} />
                </div>
                <div>
                  <Label>Nazwa zawodów (opcjonalnie)</Label>
                  <input className={inputCls} value={raceName} onChange={(e) => setRaceName(e.target.value)} placeholder="np. Półmaraton Poznań" />
                </div>
                <p className="col-span-2 text-xs text-muted">Ostatni tydzień będzie lżejszy, a w dniu startu pojawi się trening „Zawody”.</p>
              </div>
            )}
            {weekCount > 0 && startMonday && (
              <p className="text-sm font-semibold">Plan na {weekCount} tyg.: {fmtDate(toISO(startMonday))} – {fmtDate(toISO(addDays(startMonday, 7 * weekCount - 1)))}</p>
            )}
            {conflictBanner}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 max-w-xl">
            {availHint && <p className="text-xs rounded-lg bg-brand-50 text-brand-700 px-3 py-2">{availHint}</p>}
            <div>
              <Label>Dni treningowe</Label>
              <div className="flex gap-1.5 flex-wrap">
                {DAY_NAMES.map((n, i) => (
                  <button key={n} onClick={() => setDays(days.map((d, j) => (j === i ? !d : d)))}
                    className={`w-12 py-2 rounded-lg text-sm font-semibold border ${days[i] ? "bg-brand-600 text-white border-brand-600" : "bg-white text-muted border-[#D5D3CA]"}`}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted mt-1">Biegów w tygodniu: {trainingDays.length}. Pozostałe dni są wolne.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Dzień długiego biegu</Label>
                <select className={inputCls} value={longDow} onChange={(e) => setLongDow(Number(e.target.value))}>
                  {trainingDays.map((d) => <option key={d} value={d}>{DAY_NAMES[d]}</option>)}
                </select>
              </div>
              <div>
                <Label>Dzień akcentu (jakości)</Label>
                <select className={inputCls} value={qualityDow} onChange={(e) => setQualityDow(Number(e.target.value))} disabled={qualityMode === "none"}>
                  {trainingDays.filter((d) => d !== longDow).map((d) => <option key={d} value={d}>{DAY_NAMES[d]}</option>)}
                </select>
              </div>
            </div>
            <div>
              <Label>Rodzaj akcentu</Label>
              <select className={inputCls} value={qualityMode} onChange={(e) => setQualityMode(e.target.value as QualityMode)}>
                <option value="alternate">Naprzemiennie tempo i interwały</option>
                <option value="tempo">Zawsze tempo</option>
                <option value="intervals">Zawsze interwały</option>
                <option value="none">Bez akcentu (same spokojne i długie)</option>
              </select>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 max-w-xl">
            <p className="text-sm text-muted">
              {baselineKm ? `Średnia z ostatnich 4 tygodni: ${fmtKm(baselineKm)}. ` : "Brak danych z ostatnich tygodni. "}
              Kilometraż startowy i tempo wzrostu to Twoje decyzje, kreator tylko je zastosuje.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Kilometry w pierwszym tygodniu</Label><input className={inputCls} inputMode="decimal" value={startKm} onChange={(e) => setStartKm(e.target.value)} /></div>
              <div><Label>Wzrost co tydzień budujący (%)</Label><input className={inputCls} inputMode="decimal" value={progression} onChange={(e) => setProgression(e.target.value)} /></div>
              <div>
                <Label>Tydzień lżejszy</Label>
                <select className={inputCls} value={lightEvery} onChange={(e) => setLightEvery(e.target.value)}>
                  <option value="4">Co 4. tydzień (schemat 3+1)</option>
                  <option value="3">Co 3. tydzień (schemat 2+1)</option>
                  <option value="0">Bez tygodni lżejszych</option>
                </select>
              </div>
              <div><Label>O ile mniej w tygodniu lżejszym (%)</Label><input className={inputCls} inputMode="decimal" value={lightPct} onChange={(e) => setLightPct(e.target.value)} /></div>
              <div className="col-span-2"><Label>Sufit kilometrów tygodnia (opcjonalnie)</Label><input className={inputCls} inputMode="decimal" value={capKm} onChange={(e) => setCapKm(e.target.value)} placeholder="np. 60" /></div>
            </div>
            <p className="text-xs text-muted">Przyrost około 5–10% tygodniowo to częsta praktyka, a nie reguła. Dla zawodnika po przerwie lub z historią kontuzji zwykle warto zacząć ostrożniej.</p>
          </div>
        )}

        {step === 3 && weeks && (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div className="space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted">Popraw rodzaj i kilometry w komórkach albo wstaw gotowy szablon. „+” dodaje bieg w pustym dniu.</p>
                <button className={btnGhost} onClick={() => { if (window.confirm("Wygenerować plan od nowa? Twoje ręczne zmiany zostaną utracone.")) generate(); }}>Wygeneruj od nowa</button>
              </div>
              {weeks.map((w, wi) => (
                <div key={wi} className="border border-line rounded-xl p-2.5">
                  <div className="text-sm font-bold mb-2">
                    Tydzień {wi + 1} · {fmtDay(toISO(w.monday))}
                    {w.light && <span className="ml-2 text-xs font-semibold text-muted bg-paper rounded px-1.5 py-0.5">lżejszy</span>}
                    <span className="ml-2 text-xs font-medium text-muted">{fmtKm(stats[wi].km)}</span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5 overflow-x-auto min-w-[700px]">
                    {w.cells.map((c, di) => (
                      <div key={di} className="min-w-0">
                        <div className="text-[11px] font-semibold text-muted mb-0.5">{DAY_NAMES[di]} {addDays(w.monday, di).getDate()}</div>
                        {c ? (
                          <div className="rounded-lg border border-line p-1.5 space-y-1" style={{ boxShadow: `inset 3px 0 0 ${typeInfo(c.type).color}` }}>
                            <select
                              className="w-full text-xs bg-white border border-[#D5D3CA] rounded px-1 py-1"
                              value={c.title && templates.find((t) => t.name === c.title) ? "" : `t:${c.type}`}
                              onChange={(e) => e.target.value && pickKind(wi, di, e.target.value, c)}
                            >
                              {c.title && templates.find((t) => t.name === c.title) && <option value="">{c.title}</option>}
                              <optgroup label="Rodzaj">
                                {WORKOUT_TYPES.map((t) => <option key={t.value} value={`t:${t.value}`}>{t.label}</option>)}
                              </optgroup>
                              {templates.length > 0 && (
                                <optgroup label="Szablony">
                                  {templates.map((t) => <option key={t.id} value={`tpl:${t.id}`}>{t.is_system ? "Firtel: " : ""}{t.name}</option>)}
                                </optgroup>
                              )}
                            </select>
                            <div className="flex items-center gap-1">
                              <input
                                className="w-full text-xs bg-white border border-[#D5D3CA] rounded px-1 py-1"
                                inputMode="decimal"
                                value={c.km ?? ""}
                                aria-label="Kilometry"
                                onChange={(e) => {
                                  const v = e.target.value.replace(",", ".");
                                  updateCell(wi, di, { ...c, km: v === "" ? null : Number(v) || 0, title: c.title === autoTitle(c.type, c.km) ? null : c.title });
                                }}
                              />
                              <span className="text-[11px] text-muted">km</span>
                              <button onClick={() => updateCell(wi, di, null)} aria-label="Usuń trening" className="text-muted hover:text-red-700 px-1">×</button>
                            </div>
                            <button onClick={() => { setShowSteps(false); setDetail({ wi, di, cell: { ...c } }); }}
                              className="w-full text-[11px] font-semibold text-brand-600 text-left">
                              {c.description ? "✎ Szczegóły (opis dodany)" : "＋ Szczegóły i kroki"}
                            </button>
                          </div>
                        ) : (
                          <button onClick={() => updateCell(wi, di, { type: "easy", km: 5, title: null, description: null, duration: null })}
                            className="w-full border border-dashed border-[#BDBBB1] rounded-lg py-3 text-muted text-sm">+</button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {live}
          </div>
        )}

        {step === 4 && weeks && (
          <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
            <div className="space-y-4 min-w-0">
              {conflictBanner}
              <div className="rounded-xl border border-line p-4 space-y-1">
                <div className="font-bold">Podsumowanie</div>
                <div className="text-sm">{weeks.length} tyg. · {rows.length} treningów · {fmtKm(rows.reduce((a, r) => a + (r.cell.type === "rest" ? 0 : r.cell.km ?? 0), 0))} łącznie</div>
                <div className="text-sm text-muted">{fmtDate(toISO(weeks[0].monday))} – {fmtDate(toISO(addDays(weeks[weeks.length - 1].monday, 6)))}</div>
              </div>
              {occupied.size > 0 && (
                <label className="flex items-start gap-2 text-sm bg-[#FBEBCF] text-[#8A4F05] rounded-lg px-3 py-2 cursor-pointer">
                  <input type="checkbox" className="mt-1 accent-[#0E6B5B]" checked={skipOccupied} onChange={(e) => setSkipOccupied(e.target.checked)} />
                  <span>W tym okresie {athlete.first_name} ma już treningi w {occupied.size} dniach. Pomiń dni, w których coś już jest (zalecane). Bez zaznaczenia nowe treningi dojdą obok.</span>
                </label>
              )}
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="checkbox" className="mt-1 accent-[#0E6B5B]" checked={addCycle} onChange={(e) => setAddCycle(e.target.checked)} />
                <span>Dodaj też cykl na cały ten okres</span>
              </label>
              {addCycle && <input className={inputCls} placeholder="Nazwa cyklu, np. Baza" value={cycleName} onChange={(e) => setCycleName(e.target.value)} />}
              {addCycle && conflicts && conflicts.cycles.length > 0 && (
                <p className="text-xs text-[#8A4F05]">Nowy cykl będzie nachodził na: {conflicts.cycles.map((c) => c.name).join(", ")}. Cykle możesz potem poprawić w kalendarzu.</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                <button className={btnPrimary} disabled={busy || rows.length === 0} onClick={() => save(true)}>Zapisz i opublikuj</button>
                <button className={btnGhost} disabled={busy || rows.length === 0} onClick={() => save(false)}>Zapisz jako szkice</button>
              </div>
              <p className="text-xs text-muted">Publikacja to jedno powiadomienie dla zawodnika. Szkice możesz dopracować w kalendarzu i opublikować później.</p>
            </div>
            {live}
          </div>
        )}

        {detail && (
          <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-3" onClick={() => setDetail(null)}>
            <div role="dialog" aria-label="Szczegóły treningu" className="bg-white w-full max-w-xl rounded-2xl p-4 max-h-[92vh] overflow-y-auto space-y-3" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <h3 className="font-bold">
                  Szczegóły: {DAY_NAMES[detail.di]} {fmtDate(toISO(addDays(weeks![detail.wi].monday, detail.di)))}
                </h3>
                <button onClick={() => setDetail(null)} aria-label="Zamknij" className="text-muted text-2xl leading-none px-2">×</button>
              </div>
              <div>
                <Label>Rodzaj</Label>
                <select className={inputCls} value={detail.cell.type} onChange={(e) => setDetail({ ...detail, cell: { ...detail.cell, type: e.target.value as WorkoutType } })}>
                  {WORKOUT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <Label>Tytuł</Label>
                <input className={inputCls} placeholder={autoTitle(detail.cell.type, detail.cell.km)} value={detail.cell.title ?? ""}
                  onChange={(e) => setDetail({ ...detail, cell: { ...detail.cell, title: e.target.value.trim() ? e.target.value : null } })} />
              </div>
              <div>
                <Label>Opis dla zawodnika</Label>
                <textarea className={inputCls} rows={4} value={detail.cell.description ?? ""}
                  onChange={(e) => setDetail({ ...detail, cell: { ...detail.cell, description: e.target.value || null } })} />
                {!showSteps && (
                  <button type="button" className="mt-1.5 text-sm font-semibold text-brand-600" onClick={() => setShowSteps(true)}>
                    Zbuduj trening z kroków (np. 4 × 200 m, 100 m przerwy)
                  </button>
                )}
              </div>
              {showSteps && (
                <StepsBuilder
                  defaultPace={settings.pace}
                  onClose={() => setShowSteps(false)}
                  onApply={(r) => {
                    setDetail({ ...detail, cell: { ...detail.cell, description: r.text, km: r.km, duration: r.min } });
                    setShowSteps(false);
                  }}
                />
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Dystans (km)</Label>
                  <input className={inputCls} inputMode="decimal" value={detail.cell.km ?? ""}
                    onChange={(e) => { const v = e.target.value.replace(",", "."); setDetail({ ...detail, cell: { ...detail.cell, km: v === "" ? null : Number(v) || 0 } }); }} />
                </div>
                <div>
                  <Label>Czas (min)</Label>
                  <input className={inputCls} inputMode="numeric" value={detail.cell.duration ?? ""}
                    onChange={(e) => { const v = e.target.value; setDetail({ ...detail, cell: { ...detail.cell, duration: v === "" ? null : Number(v) || 0 } }); }} />
                </div>
              </div>
              <div className="flex gap-2">
                <button className={btnPrimary} onClick={() => { updateCell(detail.wi, detail.di, detail.cell); setDetail(null); }}>Zastosuj</button>
                <button className={btnGhost} onClick={() => setDetail(null)}>Anuluj</button>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-between gap-2 mt-5 pt-3 border-t border-line">
          <button className={btnGhost} onClick={() => { setErr(null); step === 0 ? onClose() : setStep(step - 1); }}>{step === 0 ? "Anuluj" : "Wstecz"}</button>
          {step < 4 && <button className={btnPrimary} onClick={next}>{step === 3 ? "Podgląd" : "Dalej"}</button>}
        </div>
      </div>
    </div>
  );
}
