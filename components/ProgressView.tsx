"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls } from "@/components/shared";
import { loadPlanIds, loadRange, RangeData } from "@/lib/data";
import { fmtPaceVal, monthStats, summarize, weekStats } from "@/lib/progress";
import { AthleteProfileCard } from "@/components/AthleteProfile";
import { daysUntil, fmtDuration, paceFrom } from "@/lib/profile";
import { addDays, fmtDate, fmtDay, fmtKm, startOfWeek, toISO } from "@/lib/workout";

const BRAND = "#0E6B5B";
const MUTED = "#5E6A65";
const GRID = "#E4E2DA";
const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

type Note = { id: string; body: string; created_at: string };

function BarChart({ labels, bars, marks, height = 150, ariaLabel }: {
  labels: string[]; bars: number[]; marks?: number[]; height?: number; ariaLabel: string;
}) {
  const W = 600, padL = 34, padB = 22, padT = 8;
  const H = height;
  const max = Math.max(1, ...bars, ...(marks ?? [0]));
  const step = Math.ceil(max / 4 / 5) * 5 || 5;
  const top = step * 4;
  const innerH = H - padB - padT;
  const bw = (W - padL) / bars.length;
  const y = (v: number) => padT + innerH - (v / top) * innerH;
  return (
    <div className="overflow-x-auto">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="w-full h-auto min-w-[520px]">
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line x1={padL} x2={W} y1={y(step * i)} y2={y(step * i)} stroke={GRID} strokeWidth="1" />
          <text x={padL - 5} y={y(step * i) + 4} fontSize="10" textAnchor="end" fill={MUTED}>{step * i}</text>
        </g>
      ))}
      {bars.map((v, i) => (
        <g key={i}>
          <rect x={padL + i * bw + bw * 0.18} width={bw * 0.64} y={y(v)} height={Math.max(0, padT + innerH - y(v))} rx="2" fill={BRAND} />
          {marks && marks[i] > 0 && (
            <line x1={padL + i * bw + bw * 0.08} x2={padL + i * bw + bw * 0.92} y1={y(marks[i])} y2={y(marks[i])} stroke="#C26A12" strokeWidth="2.5" />
          )}
          <text x={padL + i * bw + bw / 2} y={H - 6} fontSize="9.5" textAnchor="middle" fill={MUTED}>{labels[i]}</text>
        </g>
      ))}
    </svg>
    </div>
  );
}

function LineChart({ labels, values, fmt, invert, ariaLabel, color = BRAND }: {
  labels: string[]; values: (number | null)[]; fmt: (v: number) => string; invert?: boolean; ariaLabel: string; color?: string;
}) {
  const W = 300, H = 110, padL = 38, padB = 18, padT = 10, padR = 8;
  const nums = values.filter((v): v is number => v != null);
  if (nums.length < 2) {
    return <p className="text-sm text-muted py-6">Za mało danych, potrzeba przynajmniej dwóch tygodni z wpisami.</p>;
  }
  let lo = Math.min(...nums), hi = Math.max(...nums);
  if (hi - lo < 0.001) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15;
  lo -= pad; hi += pad;
  const n = values.length;
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - padR);
  const y = (v: number) => {
    const t = (v - lo) / (hi - lo);
    return padT + (invert ? t : 1 - t) * (H - padT - padB);
  };
  const segs: { i: number; v: number }[][] = [];
  let cur: { i: number; v: number }[] = [];
  values.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push({ i, v }); });
  if (cur.length) segs.push(cur);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="w-full h-auto">
      {ticks.map((t, k) => (
        <g key={k}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={GRID} />
          <text x={padL - 4} y={y(t) + 3.5} fontSize="9.5" textAnchor="end" fill={MUTED}>{fmt(t)}</text>
        </g>
      ))}
      {segs.map((sg, k) => (
        <polyline key={k} fill="none" stroke={color} strokeWidth="2" points={sg.map((p) => `${x(p.i)},${y(p.v)}`).join(" ")} />
      ))}
      {values.map((v, i) => v != null && <circle key={i} cx={x(i)} cy={y(v)} r="3" fill={color} />)}
      <text x={padL} y={H - 4} fontSize="9" fill={MUTED}>{labels[0]}</text>
      <text x={W - padR} y={H - 4} fontSize="9" fill={MUTED} textAnchor="end">{labels[n - 1]}</text>
    </svg>
  );
}

function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="bg-white border border-line rounded-2xl p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="text-3xl font-bold mt-1" style={{ color: tone }}>{value}</div>
      {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
    </div>
  );
}

export default function ProgressView({
  role, coachId, athleteId, athleteName,
}: {
  role: "coach" | "athlete"; coachId?: string; athleteId: string; athleteName: string;
}) {
  const todayISO = toISO(new Date());
  const [data, setData] = useState<RangeData | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [goal, setGoal] = useState<{ name: string | null; date: string; km: number | null; sec: number | null } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(null);
    const planMap = await loadPlanIds(role === "coach" ? { coachId, athleteId } : { athleteId });
    const from = toISO(addDays(startOfWeek(new Date()), -182));
    const to = toISO(addDays(new Date(), 180));
    setData(await loadRange(Object.keys(planMap), from, to));
    const { data: g } = await supabase.from("athlete_profiles").select("goal_name, goal_date, goal_distance_km, goal_target_sec").eq("athlete_id", athleteId).maybeSingle();
    const gg = g as any;
    setGoal(gg?.goal_date ? { name: gg.goal_name, date: gg.goal_date, km: gg.goal_distance_km, sec: gg.goal_target_sec } : null);
    if (role === "coach" && coachId) {
      const { data: n } = await supabase.from("coach_notes").select("id, body, created_at")
        .eq("coach_id", coachId).eq("athlete_id", athleteId).order("created_at", { ascending: false });
      setNotes((n ?? []) as Note[]);
    }
  }, [role, coachId, athleteId]);
  useEffect(() => { load(); }, [load]);

  const weeks = useMemo(() => (data ? weekStats(data.sessions, data.logs, todayISO) : []), [data, todayISO]);
  const months = useMemo(() => (data ? monthStats(data.sessions, data.logs, todayISO) : []), [data, todayISO]);
  const sum = useMemo(() => (data ? summarize(weeks, data.sessions, data.logs, todayISO) : null), [data, weeks, todayISO]);

  async function addNote() {
    if (!noteText.trim() || !coachId) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from("coach_notes").insert({ coach_id: coachId, athlete_id: athleteId, body: noteText.trim() });
    setBusy(false);
    if (error) { setErr("Nie udało się zapisać notatki: " + error.message); return; }
    setNoteText("");
    await load();
  }
  async function removeNote(id: string) {
    if (!window.confirm("Usunąć tę notatkę?")) return;
    await supabase.from("coach_notes").delete().eq("id", id);
    setNotes(notes.filter((n) => n.id !== id));
  }

  if (!data || !sum) return <p className="text-muted text-sm">Ładuję postępy…</p>;

  const hasAny = data.sessions.length > 0;
  const wLabels = weeks.map((w) => fmtDay(w.monday));
  const kmDelta = sum.kmDeltaPct;
  // Cel z profilu zawodnika ma pierwszeństwo przed treningiem „Zawody” z planu.
  const goalDays = goal ? daysUntil(goal.date, todayISO) : null;
  const target: { days: number; sub: string } | null = goal && goalDays != null && goalDays >= 0
    ? {
        days: goalDays,
        sub: [goal.name, fmtDate(goal.date), goal.sec ? `cel ${fmtDuration(goal.sec)}${goal.km ? ` (${paceFrom(goal.sec, goal.km)})` : ""}` : null].filter(Boolean).join(", "),
      }
    : sum.nextRace ? { days: sum.nextRace.days, sub: `${sum.nextRace.title}, ${fmtDate(sum.nextRace.date)}` } : null;
  const execTone = sum.execPct == null ? undefined : sum.execPct >= 80 ? "#1B5E37" : sum.execPct >= 60 ? "#8A4F05" : "#9C1F18";

  return (
    <div className="space-y-5 max-w-4xl">
      <header>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Postępy{role === "coach" ? `: ${athleteName}` : ""}</h1>
        <p className="text-sm text-muted">Ostatnie 12 tygodni na podstawie planu i wpisanych wyników.</p>
      </header>

      {role === "coach" && coachId && <AthleteProfileCard athleteId={athleteId} coachId={coachId} name={athleteName} />}

      {!hasAny && (
        <div className="bg-white border border-line rounded-2xl p-5 text-sm text-muted">
          {role === "coach" ? "Ten zawodnik nie ma jeszcze treningów w planie. Gdy dodasz plan i pojawią się wyniki, zobaczysz tu wykresy." : "Gdy trener doda plan, a Ty zaczniesz wpisywać wyniki, zobaczysz tu swoje wykresy."}
        </div>
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Km, ostatnie 4 tyg." value={fmtKm(sum.last4Km)}
          sub={kmDelta == null ? "Brak danych do porównania" : `${kmDelta >= 0 ? "+" : ""}${kmDelta}% wobec 4 tyg. wcześniej`} />
        <Tile label="Wykonanie planu" value={sum.execPct == null ? "–" : `${sum.execPct}%`} tone={execTone}
          sub="treningi z wpisem do tych, które już minęły" />
        <Tile label="Regularność" value={`${sum.activeWeeks}/${sum.totalWeeks}`}
          sub={`tygodni z treningiem${sum.streak > 1 ? `, passa ${sum.streak}` : ""}`} />
        <Tile label="Do startu" value={target ? (target.days === 0 ? "dziś" : `${target.days} dni`) : "–"}
          sub={target ? target.sub : "Ustaw cel w profilu zawodnika albo dodaj w planie trening „Zawody”"} />
      </section>

      <section className="bg-white border border-line rounded-2xl p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
          <h2 className="font-bold">Kilometry tygodniowo</h2>
          <div className="text-xs text-muted flex gap-3">
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: BRAND }} /> wykonane</span>
            <span className="flex items-center gap-1"><span className="inline-block w-3 h-0.5" style={{ background: "#C26A12", height: 3 }} /> plan</span>
          </div>
        </div>
        <BarChart labels={wLabels} bars={weeks.map((w) => Math.round(w.doneKm * 10) / 10)} marks={weeks.map((w) => w.plannedKm)}
          ariaLabel="Kilometry wykonane i zaplanowane w kolejnych tygodniach" />
        <p className="text-xs text-muted">Etykiety pokazują poniedziałek tygodnia (dd.mm).</p>
        <details className="mt-2">
          <summary className="text-sm font-semibold text-brand-600 cursor-pointer">Pokaż dane tygodniowe</summary>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="py-1 pr-3">Tydzień od</th><th className="pr-3">Plan</th><th className="pr-3">Wykonane</th><th className="pr-3">Treningi</th><th className="pr-3">RPE</th><th className="pr-3">Tempo</th><th>Tętno</th></tr></thead>
              <tbody>
                {[...weeks].reverse().map((w) => (
                  <tr key={w.monday} className="border-t border-[#ECEBE5]">
                    <td className="py-1 pr-3">{fmtDate(w.monday)}</td>
                    <td className="pr-3">{fmtKm(w.plannedKm)}</td>
                    <td className="pr-3">{fmtKm(w.doneKm)}</td>
                    <td className="pr-3">{w.done}/{w.due}</td>
                    <td className="pr-3">{w.rpe != null ? (Math.round(w.rpe * 10) / 10).toString().replace(".", ",") : "–"}</td>
                    <td className="pr-3">{w.pace != null ? `${fmtPaceVal(w.pace)}/km` : "–"}</td>
                    <td>{w.hr != null ? Math.round(w.hr) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="grid md:grid-cols-3 gap-3">
        <div className="bg-white border border-line rounded-2xl p-4">
          <h2 className="font-bold">Tempo spokojnych biegów</h2>
          <p className="text-xs text-muted mb-1">Biegi spokojne i długie. Wyżej = szybciej.</p>
          <LineChart labels={wLabels} values={weeks.map((w) => w.pace)} fmt={fmtPaceVal} invert ariaLabel="Średnie tempo spokojnych biegów w kolejnych tygodniach" />
        </div>
        <div className="bg-white border border-line rounded-2xl p-4">
          <h2 className="font-bold">Tętno przy spokojnych biegach</h2>
          <p className="text-xs text-muted mb-1">Średnie tętno ze Stravy. Niżej przy podobnym tempie = lepsza forma.</p>
          <LineChart labels={wLabels} values={weeks.map((w) => w.hr)} fmt={(v) => String(Math.round(v))} color="#B3261E" ariaLabel="Średnie tętno w kolejnych tygodniach" />
        </div>
        <div className="bg-white border border-line rounded-2xl p-4">
          <h2 className="font-bold">Odczuwany wysiłek (RPE)</h2>
          <p className="text-xs text-muted mb-1">Średnie RPE ze wszystkich wpisów tygodnia.</p>
          <LineChart labels={wLabels} values={weeks.map((w) => w.rpe)} fmt={(v) => (Math.round(v * 10) / 10).toString().replace(".", ",")} color="#6A3F93" ariaLabel="Średnie RPE w kolejnych tygodniach" />
        </div>
      </section>

      <section className="bg-white border border-line rounded-2xl p-4">
        <h2 className="font-bold mb-1">Miesiące</h2>
        <BarChart labels={months.map((m) => MONTHS[Number(m.key.slice(5)) - 1])} bars={months.map((m) => Math.round(m.doneKm))} marks={months.map((m) => Math.round(m.plannedKm))}
          height={140} ariaLabel="Kilometry wykonane i zaplanowane w kolejnych miesiącach" />
        <p className="text-xs text-muted">Pomarańczowa kreska to plan całego miesiąca, więc w bieżącym miesiącu będzie wyżej niż wykonanie.</p>
      </section>

      {role === "coach" && (
        <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
          <div>
            <h2 className="font-bold">Notatki trenera</h2>
            <p className="text-xs text-muted">Widzisz je tylko Ty, {athleteName} ich nie widzi. Nie wpisuj tu danych o zdrowiu.</p>
          </div>
          {err && <p className="text-sm text-red-700">{err}</p>}
          <textarea className={inputCls} rows={3} placeholder="np. Po półmaratonie zwolnić tydzień, praca nad rytmem w interwałach" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
          <button className={btnPrimary} disabled={busy || !noteText.trim()} onClick={addNote}>Dodaj notatkę</button>
          {notes.length === 0 ? <p className="text-sm text-muted">Brak notatek.</p> : (
            <ul className="space-y-2 list-none p-0">
              {notes.map((n) => (
                <li key={n.id} className="rounded-lg bg-paper px-3 py-2 flex justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-muted">{fmtDate(n.created_at.slice(0, 10))}</div>
                    <div className="text-sm whitespace-pre-line break-words">{n.body}</div>
                  </div>
                  <button className="text-xs text-muted hover:text-red-700 shrink-0" onClick={() => removeNote(n.id)}>Usuń</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
