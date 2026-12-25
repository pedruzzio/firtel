"use client";

import { useEffect, useMemo, useState } from "react";
import { AthleteLite } from "@/components/CoachApp";
import { Avatar, btnGhost, btnPrimary } from "@/components/shared";
import { supabase } from "@/lib/supabaseClient";
import { loadCycles, loadPlanIds, loadRange, RangeData } from "@/lib/data";
import { DEFAULT_SETTINGS, mergeSettings, PlanSettings, summarizeWeek } from "@/lib/planning";
import {
  addDays, Cycle, CYCLE_COLORS, cycleAt, DAY_NAMES, EXEC_STYLE, execState, fmtKm,
  fmtDate, fromISO, startOfWeek, toISO, weekLabel,
} from "@/lib/workout";

function plural(n: number, one: string, few: string, many: string) {
  if (n === 1) return one;
  const l = n % 10, h = n % 100;
  return l >= 2 && l <= 4 && !(h >= 12 && h <= 14) ? few : many;
}

type Flag = { text: string; tone: "red" | "amber" | "teal" };
const FLAG_STYLE = {
  red: { bg: "#F9E1DE", fg: "#9C1F18" },
  amber: { bg: "#FBEBCF", fg: "#8A4F05" },
  teal: { bg: "#E1EFEA", fg: "#0B5A4C" },
};

export default function CoachAthletes({
  coachId, athletes, onOpen, onInvite,
}: {
  coachId: string;
  athletes: AthleteLite[];
  onOpen: (id: string) => void;
  onInvite: () => void;
}) {
  const todayISO = toISO(new Date());
  const [monday, setMonday] = useState(startOfWeek(new Date()));
  const [planMap, setPlanMap] = useState<Record<string, string>>({});
  const [data, setData] = useState<RangeData | null>(null);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [settings, setSettings] = useState<PlanSettings>(DEFAULT_SETTINGS);
  const [goals, setGoals] = useState<Record<string, { name: string | null; date: string }>>({});

  useEffect(() => {
    (async () => {
      const [pm, cy] = await Promise.all([loadPlanIds({ coachId }), loadCycles({ coachId })]);
      setPlanMap(pm);
      setCycles(cy);
      const { data: st } = await supabase.from("coach_settings").select("settings").eq("coach_id", coachId).maybeSingle();
      setSettings(mergeSettings((st as any)?.settings));
      const { data: gs } = await supabase.from("athlete_profiles").select("athlete_id, goal_name, goal_date").not("goal_date", "is", null);
      const gm: Record<string, { name: string | null; date: string }> = {};
      for (const g of (gs ?? []) as any[]) gm[g.athlete_id] = { name: g.goal_name, date: g.goal_date };
      setGoals(gm);
    })();
  }, [coachId]);

  useEffect(() => {
    (async () => {
      const planIds = Object.keys(planMap);
      const d = await loadRange(planIds, toISO(addDays(monday, -35)), toISO(addDays(monday, 120)));
      setData(d);
    })();
  }, [planMap, monday]);

  const weekStartISO = toISO(monday);
  const weekEndISO = toISO(addDays(monday, 6));

  const rows = useMemo(() => {
    if (!data) return [];
    return athletes.map((a) => {
      const sessions = data.sessions.filter((s) => planMap[s.plan_id] === a.id);
      const weekSessions = sessions.filter((s) => s.session_date >= weekStartISO && s.session_date <= weekEndISO);

      const dots = DAY_NAMES.map((_, i) => {
        const iso = toISO(addDays(monday, i));
        const day = weekSessions.filter((s) => s.session_date === iso && s.workout_type !== "rest");
        if (day.length === 0) return { iso, state: "rest" as const };
        const states = day.map((s) => execState(s, data.logs[s.id], todayISO));
        const pick = states.find((x) => x === "missed" || x === "skipped") ?? states.find((x) => x === "partial") ?? states[0];
        return { iso, state: pick };
      });

      const planned = weekSessions.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_distance_km ?? 0), 0);
      const done = weekSessions.reduce((n, s) => {
        const l = data.logs[s.id];
        return n + (l && l.status !== "skipped" ? l.actual_distance_km ?? 0 : 0);
      }, 0);

      const due = weekSessions.filter((s) => s.workout_type !== "rest" && s.session_date <= todayISO);
      const missed = due.filter((s) => !data.logs[s.id] && s.session_date < todayISO).length;
      const dueDone = due.filter((s) => data.logs[s.id] && data.logs[s.id].status !== "skipped").length;

      const logs = sessions
        .map((s) => data.logs[s.id])
        .filter(Boolean)
        .sort((x, y) => y.created_at.localeCompare(x.created_at));
      const last = logs[0];
      let lastText = "Brak wpisów w ostatnich 5 tygodniach";
      if (last) {
        const parts: string[] = [];
        if (last.status === "skipped") parts.push("Nie wyszło");
        else if (last.rpe) parts.push(`RPE ${last.rpe}`);
        if (last.comment) parts.push(`„${last.comment}”`);
        lastText = parts.join(" · ") || "Zrobione";
      }
      const daysSince = last ? Math.floor((Date.now() - new Date(last.created_at).getTime()) / 86400000) : null;
      const sinceText = daysSince == null ? "" : daysSince === 0 ? "dziś" : daysSince === 1 ? "wczoraj" : `${daysSince} dni temu`;
      const week = summarizeWeek(sessions, data.logs, monday, settings);
      const nextRace = sessions
        .filter((s) => s.workout_type === "race" && s.session_date >= todayISO)
        .sort((x, y) => x.session_date.localeCompare(y.session_date))[0];
      const goal = goals[a.id] && goals[a.id].date >= todayISO ? goals[a.id] : null;
      const raceTitle = goal ? goal.name || "Cel" : nextRace?.title ?? null;
      const raceDate = goal ? goal.date : nextRace?.session_date ?? null;
      const raceDays = raceDate ? Math.round((fromISO(raceDate).getTime() - fromISO(todayISO).getTime()) / 86400000) : null;
      const hadPlanLastWeek = sessions.some((s) => s.workout_type !== "rest" && s.session_date >= toISO(addDays(fromISO(todayISO), -7)) && s.session_date < todayISO);

      const flags: Flag[] = [];
      if (hadPlanLastWeek && (daysSince == null || daysSince >= 7)) flags.push({ text: daysSince == null ? "Brak wpisów" : `${daysSince} dni bez wpisu`, tone: "amber" });
      if (missed >= 2) flags.push({ text: `${missed} ${plural(missed, "trening", "treningi", "treningów")} bez wpisu`, tone: "red" });
      else if (missed === 1) flags.push({ text: "1 trening bez wpisu", tone: "amber" });
      const recent = last && Date.now() - new Date(last.created_at).getTime() < 7 * 86400000;
      if (recent && last.rpe != null && last.rpe >= 9) flags.push({ text: `RPE ${last.rpe}, sprawdź`, tone: "amber" });
      const newComment = sessions.some((s) =>
        (data.comments[s.id] ?? []).some(
          (c) => c.author_id === a.id && Date.now() - new Date(c.created_at).getTime() < 48 * 3600000
        )
      );
      if (newComment) flags.push({ text: "Nowy komentarz", tone: "teal" });

      return {
        a, dots, planned, done, dueCount: due.length, dueDone, flags, lastText, sinceText, week,
        raceTitle, raceDays,
        hasPlan: weekSessions.length > 0,
        cyc: cycleAt(cycles.filter((c) => c.athlete_id === a.id), todayISO),
      };
    });
  }, [data, athletes, planMap, cycles, settings, goals, monday, todayISO, weekStartISO, weekEndISO]);

  const totalDue = rows.reduce((n, r) => n + r.dueCount, 0);
  const totalDone = rows.reduce((n, r) => n + r.dueDone, 0);
  const pct = totalDue > 0 ? Math.round((totalDone / totalDue) * 100) : null;
  const needAttention = rows.filter((r) => r.flags.some((f) => f.tone !== "teal")).length;
  const totalPlanned = rows.reduce((n, r) => n + r.planned, 0);
  const totalKm = rows.reduce((n, r) => n + r.done, 0);
  const loadWarn = rows.filter((r) => r.week.warn).length;
  const soonest = rows.filter((r) => r.raceDays != null).sort((x, y) => (x.raceDays as number) - (y.raceDays as number))[0];

  if (athletes.length === 0) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-bold">Zawodnicy</h1>
        <div className="bg-white border border-line rounded-2xl p-6 mt-4">
          <p className="text-muted">
            Nikt jeszcze do Ciebie nie dołączył. Wyślij zawodnikowi swój kod zaproszenia, a po rejestracji pojawi się tutaj.
          </p>
          <button onClick={onInvite} className={`${btnPrimary} mt-4`}>
            Pokaż kod zaproszenia
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Zawodnicy</h1>
          <p className="text-muted text-sm">Tydzień {weekLabel(monday)}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className={btnGhost} aria-label="Poprzedni tydzień" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
          <button className={btnGhost} onClick={() => setMonday(startOfWeek(new Date()))}>Dziś</button>
          <button className={btnGhost} aria-label="Następny tydzień" onClick={() => setMonday(addDays(monday, 7))}>›</button>
        </div>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-line rounded-2xl p-4">
          <div className="text-sm text-muted">Km w tym tygodniu</div>
          <div className="text-3xl font-bold mt-1">{fmtKm(totalKm)}</div>
          <div className="text-xs text-muted mt-1">{totalPlanned > 0 ? `z ${fmtKm(totalPlanned)} w planie` : "brak planu"}</div>
        </div>
        <div className="bg-white border border-line rounded-2xl p-4">
          <div className="text-sm text-muted">Wykonanie planu do dziś</div>
          <div className="text-3xl font-bold mt-1">{pct == null ? "–" : `${pct}%`}</div>
        </div>
        <div className="bg-white border border-line rounded-2xl p-4">
          <div className="text-sm text-muted">Wymagają reakcji</div>
          <div className="text-3xl font-bold mt-1" style={{ color: needAttention ? "#B3261E" : undefined }}>{needAttention}</div>
        </div>
        <div className="bg-white border border-line rounded-2xl p-4">
          <div className="text-sm text-muted">Skok obciążenia</div>
          <div className="text-3xl font-bold mt-1" style={{ color: loadWarn ? "#8A4F05" : undefined }}>{loadWarn}</div>
          <div className="text-xs text-muted mt-1">powyżej progu wobec średniej 4 tyg.</div>
        </div>
        <div className="bg-white border border-line rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="text-sm text-muted">Najbliższy start</div>
          <div className="text-3xl font-bold mt-1">{soonest ? (soonest.raceDays === 0 ? "dziś" : `${soonest.raceDays} dni`) : "–"}</div>
          <div className="text-xs text-muted mt-1 truncate">{soonest ? `${soonest.a.first_name}: ${soonest.raceTitle}` : "brak zawodów w planach"}</div>
        </div>
      </section>

      <section className="bg-white border border-line rounded-2xl overflow-x-auto">
        <div className="min-w-[960px]">
          <div className="grid grid-cols-[1.3fr_1fr_190px_140px_110px_1.5fr] gap-4 px-5 py-3 text-xs font-semibold text-muted uppercase tracking-wide">
            <div>Zawodnik</div>
            <div>Cykl</div>
            <div className="flex justify-between w-[164px]">
              {DAY_NAMES.map((d) => <span key={d}>{d}</span>)}
            </div>
            <div>Kilometry</div>
            <div>Obciążenie</div>
            <div>Ostatni wpis</div>
          </div>
          {!data && <div className="px-5 py-6 text-muted text-sm">Ładowanie...</div>}
          {rows.map((r) => {
            const cc = r.cyc ? CYCLE_COLORS[r.cyc.cycle.color] : null;
            const w = r.planned > 0 ? Math.min(100, (r.done / r.planned) * 100) : 0;
            return (
              <button
                key={r.a.id}
                onClick={() => onOpen(r.a.id)}
                className="w-full text-left grid grid-cols-[1.3fr_1fr_190px_140px_110px_1.5fr] gap-4 px-5 py-4 border-t border-[#ECEBE5] items-center hover:bg-paper"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar first={r.a.first_name} last={r.a.last_name} />
                  <div className="min-w-0">
                    <div className="font-semibold">{r.a.first_name} {r.a.last_name}</div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {r.flags.slice(0, 2).map((f) => (
                        <span key={f.text} className="text-xs font-semibold px-2 py-0.5 rounded-full"
                          style={{ background: FLAG_STYLE[f.tone].bg, color: FLAG_STYLE[f.tone].fg }}>
                          {f.text}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  {r.cyc && cc ? (
                    <span className="text-sm font-semibold px-2.5 py-1 rounded-lg inline-block"
                      style={{ background: cc.bg, color: cc.fg }}>
                      {r.cyc.cycle.name} · tydz. {r.cyc.week}/{r.cyc.weeks}
                    </span>
                  ) : (
                    <span className="text-sm text-muted">Brak cyklu</span>
                  )}
                </div>
                <div className="flex justify-between w-[164px]">
                  {r.dots.map((d) => {
                    const st = EXEC_STYLE[d.state];
                    const isToday = d.iso === todayISO;
                    const planned = d.state === "planned";
                    return (
                      <span key={d.iso} title={st.label}
                        className="w-4 h-4 rounded-full inline-block"
                        style={{
                          background: planned ? "#fff" : st.dot,
                          border: `2px solid ${planned ? "#9AA39E" : st.dot}`,
                          boxShadow: isToday ? "0 0 0 3px #BFDDD5" : "none",
                        }} />
                    );
                  })}
                </div>
                <div>
                  <div className="font-semibold text-sm">
                    {r.planned > 0 ? `${fmtKm(r.done)} / ${fmtKm(r.planned)}` : "Brak planu"}
                  </div>
                  <div className="h-1.5 rounded bg-[#ECEBE5] mt-1.5 w-28">
                    <div className="h-1.5 rounded bg-brand-600" style={{ width: `${w}%` }} />
                  </div>
                </div>
                <div className="text-sm" title="Obciążenie planowane (czas × RPE) wobec średniej z 4 poprzednich tygodni">
                  {r.week.loadDeltaPct == null ? <span className="text-muted">–</span> : (
                    <span className="font-semibold" style={{ color: r.week.warn ? "#8A4F05" : "#3A4540" }}>
                      {r.week.loadDeltaPct >= 0 ? "+" : ""}{r.week.loadDeltaPct}%{r.week.warn ? " ⚠" : ""}
                    </span>
                  )}
                  {r.raceDays != null && <div className="text-xs text-muted">Start za {r.raceDays} dni</div>}
                </div>
                <div className="text-sm text-[#3A4540] min-w-0">
                  {r.sinceText && <div className="text-xs text-muted">{r.sinceText}</div>}
                  <div className="truncate">{r.lastText}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-4 text-xs text-muted">
        {(["done", "partial", "missed", "planned", "rest"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full inline-block"
              style={{ background: k === "planned" ? "#fff" : EXEC_STYLE[k].dot, border: `2px solid ${k === "planned" ? "#9AA39E" : EXEC_STYLE[k].dot}` }} />
            {k === "missed" ? "brak wpisu / nie wyszło" : EXEC_STYLE[k].label.toLowerCase()}
          </span>
        ))}
      </div>
    </div>
  );
}
