// Automatyczne dopasowanie zaplanowanych treningów do aktywności ze Stravy.
// Wynik to SZKIC do potwierdzenia przez zawodnika (RPE zawsze wpisuje zawodnik).

import { Session, SessionLog, WorkoutType } from "@/lib/workout";

export type StravaActivity = {
  id: string;
  strava_activity_id: string;
  activity_date: string;
  distance_km: number | null;
  duration_minutes: number | null;
  activity_type: string | null;
  raw_data: any;
};

const RUN_TYPES = ["Run", "TrailRun", "VirtualRun"];
const STRENGTH_TYPES = ["WeightTraining", "Workout", "Crossfit"];

function compatible(sessionType: WorkoutType, act: StravaActivity): boolean {
  const t = act.raw_data?.sport_type ?? act.activity_type ?? "";
  if (sessionType === "strength") return STRENGTH_TYPES.includes(t);
  if (sessionType === "rest") return false;
  return RUN_TYPES.includes(t);
}

function isRun(act: StravaActivity): boolean {
  const t = act.raw_data?.sport_type ?? act.activity_type ?? "";
  return RUN_TYPES.includes(t);
}

export type Draft = {
  distanceKm: number | null;
  durationMin: number | null;
  avgHeartrate: number | null;
  elevationGain: number | null;
  status: "done" | "partial";
  activityIds: string[];
  names: string[];
};

export type Suggestion = {
  session: Session;
  draft: Draft;
  confidence: "high" | "low";
};

function buildDraft(session: Session, acts: StravaActivity[]): Draft {
  const dist = acts.reduce((n, a) => n + (a.distance_km ?? 0), 0);
  const moving = acts.reduce((n, a) => n + (a.raw_data?.moving_time ?? (a.duration_minutes ?? 0) * 60), 0);
  let hrW = 0, hrT = 0;
  for (const a of acts) {
    const hr = a.raw_data?.average_heartrate;
    const t = a.raw_data?.moving_time ?? 0;
    if (hr && t) { hrW += hr * t; hrT += t; }
  }
  const elev = acts.reduce((n, a) => n + (a.raw_data?.total_elevation_gain ?? 0), 0);
  const distanceKm = dist > 0 ? Math.round(dist * 100) / 100 : null;
  const planned = session.planned_distance_km;
  const status: "done" | "partial" =
    planned && distanceKm != null && distanceKm < planned * 0.8 ? "partial" : "done";
  return {
    distanceKm,
    durationMin: moving > 0 ? Math.round(moving / 60) : null,
    avgHeartrate: hrT > 0 ? Math.round((hrW / hrT) * 10) / 10 : null,
    elevationGain: elev > 0 ? Math.round(elev * 10) / 10 : null,
    status,
    activityIds: acts.map((a) => a.strava_activity_id),
    names: acts.map((a) => a.raw_data?.name ?? "Aktywność"),
  };
}

function confidenceFor(session: Session, draft: Draft, multi: boolean): "high" | "low" {
  if (multi) return "low";
  const planned = session.planned_distance_km;
  if (!planned || draft.distanceKm == null) return "high";
  const ratio = draft.distanceKm / planned;
  return ratio >= 0.6 && ratio <= 1.5 ? "high" : "low";
}

export function matchSessions(
  sessions: Session[],
  logs: Record<string, SessionLog>,
  activities: StravaActivity[],
  todayISO: string,
  fromISO: string
): { suggestions: Suggestion[]; extras: StravaActivity[] } {
  // aktywności już powiązane z zapisanym wpisem
  const used = new Set<string>();
  for (const l of Object.values(logs)) for (const id of l.strava_activity_ids ?? []) used.add(id);

  const free = activities.filter(
    (a) => !used.has(a.strava_activity_id) && a.activity_date >= fromISO && a.activity_date <= todayISO
  );

  const suggestions: Suggestion[] = [];
  const claimed = new Set<string>();

  const dates = Array.from(new Set(sessions.map((s) => s.session_date))).filter(
    (d) => d >= fromISO && d <= todayISO
  );

  for (const date of dates) {
    const daySessions = sessions
      .filter((s) => s.session_date === date && s.workout_type !== "rest" && !logs[s.id])
      .sort((a, b) => (b.planned_distance_km ?? 0) - (a.planned_distance_km ?? 0));
    if (daySessions.length === 0) continue;

    const dayActs = free.filter((a) => a.activity_date === date);

    if (daySessions.length === 1) {
      const s = daySessions[0];
      const acts = dayActs.filter((a) => compatible(s.workout_type, a));
      if (acts.length === 0) continue;
      const draft = buildDraft(s, acts);
      suggestions.push({ session: s, draft, confidence: confidenceFor(s, draft, false) });
      acts.forEach((a) => claimed.add(a.strava_activity_id));
    } else {
      // kilka treningów jednego dnia: parujemy od największego dystansu
      const pool = [...dayActs].sort((a, b) => (b.distance_km ?? 0) - (a.distance_km ?? 0));
      for (const s of daySessions) {
        const idx = pool.findIndex((a) => compatible(s.workout_type, a));
        if (idx === -1) continue;
        const [a] = pool.splice(idx, 1);
        const draft = buildDraft(s, [a]);
        suggestions.push({ session: s, draft, confidence: "low" });
        claimed.add(a.strava_activity_id);
      }
    }
  }

  // dni, w których zawodnik już zapisał ręcznie wynik jakiegoś treningu
  const loggedDates = new Set(
    sessions.filter((s) => s.workout_type !== "rest" && logs[s.id]).map((s) => s.session_date)
  );
  // „dodatkowe”: biegi bez żadnego dopasowania
  const extras = free.filter(
    (a) => isRun(a) && !claimed.has(a.strava_activity_id) && !loggedDates.has(a.activity_date)
  );
  return { suggestions, extras };
}
