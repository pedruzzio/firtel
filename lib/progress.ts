import { addDays, fromISO, Session, SessionLog, startOfWeek, toISO } from "@/lib/workout";

export type WeekStat = {
  monday: string;
  plannedKm: number;
  doneKm: number;
  due: number; // treningi, które powinny już być wpisane
  done: number; // treningi z wpisem innym niż „nie wyszło”
  rpe: number | null; // średnie RPE
  pace: number | null; // min/km, tylko biegi spokojne i długie
  hr: number | null; // średnie tętno z biegów spokojnych i długich
  load: number; // RPE × minuty
};

const avg = (a: number[]): number | null => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function weekStats(
  sessions: Session[],
  logs: Record<string, SessionLog>,
  todayISO: string,
  weeks = 12
): WeekStat[] {
  const nowMonday = startOfWeek(fromISO(todayISO));
  const out: WeekStat[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const mon = addDays(nowMonday, -7 * i);
    const from = toISO(mon);
    const to = toISO(addDays(mon, 6));
    const list = sessions.filter((s) => s.session_date >= from && s.session_date <= to && s.workout_type !== "rest");
    let plannedKm = 0, doneKm = 0, due = 0, done = 0, load = 0, steadyKm = 0, steadyMin = 0;
    const rpes: number[] = [];
    const hrs: number[] = [];
    for (const s of list) {
      plannedKm += s.planned_distance_km ?? 0;
      const l = logs[s.id];
      const ok = l && l.status !== "skipped";
      if (s.session_date < todayISO || l) due++;
      if (!ok) continue;
      done++;
      doneKm += l.actual_distance_km ?? 0;
      if (l.rpe != null) rpes.push(l.rpe);
      if (l.rpe != null && l.actual_duration_minutes != null) load += l.rpe * l.actual_duration_minutes;
      if ((s.workout_type === "easy" || s.workout_type === "long") && l.actual_distance_km && l.actual_duration_minutes) {
        steadyKm += l.actual_distance_km;
        steadyMin += l.actual_duration_minutes;
        if (l.avg_heartrate) hrs.push(l.avg_heartrate);
      }
    }
    out.push({
      monday: from, plannedKm, doneKm, due, done,
      rpe: avg(rpes), pace: steadyKm > 0 ? steadyMin / steadyKm : null, hr: avg(hrs), load,
    });
  }
  return out;
}

export type MonthStat = { key: string; doneKm: number; plannedKm: number; sessions: number };

export function monthStats(sessions: Session[], logs: Record<string, SessionLog>, todayISO: string, months = 6): MonthStat[] {
  const now = fromISO(todayISO);
  const out: MonthStat[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    let doneKm = 0, plannedKm = 0, n = 0;
    for (const s of sessions) {
      if (!s.session_date.startsWith(key) || s.workout_type === "rest") continue;
      plannedKm += s.planned_distance_km ?? 0;
      const l = logs[s.id];
      if (l && l.status !== "skipped") { doneKm += l.actual_distance_km ?? 0; n++; }
    }
    out.push({ key, doneKm, plannedKm, sessions: n });
  }
  return out;
}

export type Summary = {
  last4Km: number;
  prev4Km: number;
  kmDeltaPct: number | null;
  execPct: number | null; // wykonanie planu, 12 tygodni
  activeWeeks: number;
  totalWeeks: number;
  streak: number; // kolejne tygodnie z co najmniej jednym treningiem
  nextRace: { date: string; title: string; days: number } | null;
  daysSinceLast: number | null;
};

export function summarize(weeks: WeekStat[], sessions: Session[], logs: Record<string, SessionLog>, todayISO: string): Summary {
  const n = weeks.length;
  const last4 = weeks.slice(Math.max(0, n - 4)).reduce((a, w) => a + w.doneKm, 0);
  const prev4 = weeks.slice(Math.max(0, n - 8), Math.max(0, n - 4)).reduce((a, w) => a + w.doneKm, 0);
  const due = weeks.reduce((a, w) => a + w.due, 0);
  const done = weeks.reduce((a, w) => a + w.done, 0);
  let streak = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (weeks[i].done > 0) streak++;
    else if (i === n - 1) continue; // bieżący tydzień bez treningu jeszcze nie przerywa passy
    else break;
  }
  const races = sessions.filter((s) => s.workout_type === "race" && s.session_date >= todayISO).sort((a, b) => a.session_date.localeCompare(b.session_date));
  const r = races[0];
  let last: string | null = null;
  for (const s of sessions) {
    const l = logs[s.id];
    if (l && l.status !== "skipped" && (!last || s.session_date > last) && s.session_date <= todayISO) last = s.session_date;
  }
  const today = fromISO(todayISO).getTime();
  return {
    last4Km: last4, prev4Km: prev4,
    kmDeltaPct: prev4 > 0 ? Math.round((last4 / prev4 - 1) * 100) : null,
    execPct: due > 0 ? Math.round((done / due) * 100) : null,
    activeWeeks: weeks.filter((w) => w.done > 0).length,
    totalWeeks: n,
    streak,
    nextRace: r ? { date: r.session_date, title: r.title, days: Math.round((fromISO(r.session_date).getTime() - today) / 86400000) } : null,
    daysSinceLast: last ? Math.round((today - fromISO(last).getTime()) / 86400000) : null,
  };
}

export function fmtPaceVal(minPerKm: number | null): string {
  if (minPerKm == null) return "–";
  const s = Math.round(minPerKm * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
