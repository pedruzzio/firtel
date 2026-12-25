import { addDays, Session, SessionLog, sessionLoad, startOfWeek, toISO, WorkoutType } from "@/lib/workout";

// Ustawienia obciążenia trenera. RPE domyślne według typu treningu to założenie (szacunek),
// bo prawdziwe RPE zawodnik zna dopiero po treningu. Trener może je zmienić.
export type PlanSettings = {
  rpe: Record<WorkoutType, number>;
  pace: number; // min/km, do szacowania czasu, gdy trening ma tylko dystans
  threshold: number; // % wzrostu obciążenia względem średniej, od którego pokazujemy ostrzeżenie
};

export const DEFAULT_SETTINGS: PlanSettings = {
  rpe: { easy: 3, tempo: 6, intervals: 8, long: 4, strength: 5, race: 9, rest: 0 },
  pace: 6,
  threshold: 10,
};

export function mergeSettings(raw: any): PlanSettings {
  const r = raw && typeof raw === "object" ? raw : {};
  const rpe = { ...DEFAULT_SETTINGS.rpe };
  if (r.rpe && typeof r.rpe === "object") {
    for (const k of Object.keys(rpe) as WorkoutType[]) {
      const v = Number(r.rpe[k]);
      if (Number.isFinite(v) && v >= 0 && v <= 10) rpe[k] = v;
    }
  }
  const pace = Number(r.pace);
  const threshold = Number(r.threshold);
  return {
    rpe,
    pace: Number.isFinite(pace) && pace >= 2 && pace <= 15 ? pace : DEFAULT_SETTINGS.pace,
    threshold: Number.isFinite(threshold) && threshold >= 1 && threshold <= 100 ? threshold : DEFAULT_SETTINGS.threshold,
  };
}

export function plannedMinutes(s: Session, st: PlanSettings): number {
  if (s.workout_type === "rest") return 0;
  if (s.planned_duration_minutes) return s.planned_duration_minutes;
  if (s.planned_distance_km) return s.planned_distance_km * st.pace;
  return 0;
}

export function plannedLoad(s: Session, st: PlanSettings): number {
  return Math.round(plannedMinutes(s, st) * (st.rpe[s.workout_type] ?? 0));
}

export type WeekSummary = {
  plannedKm: number;
  plannedMin: number;
  plannedLoad: number;
  doneKm: number;
  actualLoad: number;
  baselineLoad: number | null; // średnia z poprzednich 4 tygodni
  baselineKm: number | null;
  baselineIsEstimate: boolean; // true, gdy któryś z tygodni liczony z planu, nie z wpisów
  loadDeltaPct: number | null;
  kmDeltaPct: number | null;
  warn: boolean;
};

function inWeek(s: Session, monday: Date): boolean {
  return s.session_date >= toISO(monday) && s.session_date <= toISO(addDays(monday, 6));
}

export function summarizeWeek(
  sessions: Session[],
  logs: Record<string, SessionLog>,
  monday: Date,
  st: PlanSettings
): WeekSummary {
  const week = sessions.filter((s) => inWeek(s, monday));
  const plannedKm = week.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_distance_km ?? 0), 0);
  const plannedMin = Math.round(week.reduce((n, s) => n + plannedMinutes(s, st), 0));
  const pLoad = week.reduce((n, s) => n + plannedLoad(s, st), 0);
  const doneKm = week.reduce((n, s) => {
    const l = logs[s.id];
    return n + (l && l.status !== "skipped" ? l.actual_distance_km ?? 0 : 0);
  }, 0);
  const actualLoad = week.reduce((n, s) => n + sessionLoad(logs[s.id]), 0);

  // Baza porównania: 4 poprzednie tygodnie. Tydzień z wpisami liczymy z wpisów, bez wpisów z planu (oznaczamy jako szacunek).
  const loads: number[] = [];
  const kms: number[] = [];
  let estimate = false;
  for (let k = 1; k <= 4; k++) {
    const prev = addDays(monday, -7 * k);
    const list = sessions.filter((s) => inWeek(s, prev));
    if (list.length === 0) continue;
    const act = list.reduce((n, s) => n + sessionLoad(logs[s.id]), 0);
    const actKm = list.reduce((n, s) => {
      const l = logs[s.id];
      return n + (l && l.status !== "skipped" ? l.actual_distance_km ?? 0 : 0);
    }, 0);
    if (act > 0) {
      loads.push(act);
      kms.push(actKm);
    } else {
      const pl = list.reduce((n, s) => n + plannedLoad(s, st), 0);
      const pk = list.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_distance_km ?? 0), 0);
      if (pl > 0) {
        loads.push(pl);
        kms.push(pk);
        estimate = true;
      }
    }
  }
  const baselineLoad = loads.length ? Math.round(loads.reduce((a, b) => a + b, 0) / loads.length) : null;
  const baselineKm = kms.length ? kms.reduce((a, b) => a + b, 0) / kms.length : null;
  const loadDeltaPct = baselineLoad && pLoad > 0 ? Math.round((pLoad / baselineLoad - 1) * 100) : null;
  const kmDeltaPct = baselineKm && plannedKm > 0 ? Math.round((plannedKm / baselineKm - 1) * 100) : null;
  const warn = (loadDeltaPct != null && loadDeltaPct > st.threshold) || (kmDeltaPct != null && kmDeltaPct > st.threshold);
  return {
    plannedKm, plannedMin, plannedLoad: pLoad, doneKm, actualLoad,
    baselineLoad, baselineKm, baselineIsEstimate: estimate, loadDeltaPct, kmDeltaPct, warn,
  };
}

// Pozycja tygodniowego szablonu: dzień tygodnia 0 (pn) – 6 (nd) + treść treningu.
export type WeekItem = {
  dow: number;
  title: string;
  description: string | null;
  type: WorkoutType;
  distance: number | null;
  duration: number | null;
};

export function weekItemsFrom(sessions: Session[], monday: Date): WeekItem[] {
  const start = toISO(monday);
  return sessions
    .filter((s) => inWeek(s, monday))
    .map((s) => ({
      dow: Math.round((new Date(s.session_date + "T12:00:00").getTime() - new Date(start + "T12:00:00").getTime()) / 86400000),
      title: s.title,
      description: s.description,
      type: s.workout_type,
      distance: s.planned_distance_km,
      duration: s.planned_duration_minutes,
    }));
}

export function sessionRowsFrom(items: WeekItem[], monday: Date, planId: string, published = false) {
  return items.map((it) => ({
    plan_id: planId,
    session_date: toISO(addDays(monday, it.dow)),
    title: it.title,
    description: it.description,
    planned_distance_km: it.distance,
    planned_duration_minutes: it.duration,
    workout_type: it.type,
    published,
  }));
}

export { startOfWeek };
