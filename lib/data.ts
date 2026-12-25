import { supabase } from "@/lib/supabaseClient";
import { Comment, Cycle, Session, SessionLog, Template } from "@/lib/workout";

const SESSION_COLS =
  "id, plan_id, session_date, title, description, planned_distance_km, planned_duration_minutes, workout_type, published, group_event_id, start_time";
const LOG_COLS =
  "id, session_id, athlete_id, actual_distance_km, actual_duration_minutes, rpe, comment, status, source, strava_activity_ids, avg_heartrate, elevation_gain_m, created_at";
const COMMENT_COLS = "id, session_id, author_id, content, created_at";

export type RangeData = {
  sessions: Session[];
  logs: Record<string, SessionLog>; // po session_id
  comments: Record<string, Comment[]>; // po session_id
};

// Treningi, wyniki i komentarze dla planów w zakresie dat (włącznie).
export async function loadRange(planIds: string[], from: string, to: string): Promise<RangeData> {
  if (planIds.length === 0) return { sessions: [], logs: {}, comments: {} };

  const { data: sessionData } = await supabase
    .from("training_sessions")
    .select(SESSION_COLS)
    .in("plan_id", planIds)
    .gte("session_date", from)
    .lte("session_date", to)
    .order("session_date", { ascending: true });

  const sessions = (sessionData ?? []) as Session[];
  if (sessions.length === 0) return { sessions, logs: {}, comments: {} };

  const { data: logData } = await supabase
    .from("session_logs")
    .select(`${LOG_COLS}, training_sessions!inner(plan_id, session_date)`)
    .in("training_sessions.plan_id", planIds)
    .gte("training_sessions.session_date", from)
    .lte("training_sessions.session_date", to);

  const { data: commentData } = await supabase
    .from("session_comments")
    .select(`${COMMENT_COLS}, training_sessions!inner(plan_id, session_date)`)
    .in("training_sessions.plan_id", planIds)
    .gte("training_sessions.session_date", from)
    .lte("training_sessions.session_date", to)
    .order("created_at", { ascending: true });

  const logs: Record<string, SessionLog> = {};
  for (const row of (logData ?? []) as any[]) {
    const { training_sessions, ...log } = row;
    logs[log.session_id] = log as SessionLog;
  }
  const comments: Record<string, Comment[]> = {};
  for (const row of (commentData ?? []) as any[]) {
    const { training_sessions, ...c } = row;
    (comments[c.session_id] ||= []).push(c as Comment);
  }
  return { sessions, logs, comments };
}

export async function loadCycles(filter: { coachId?: string; athleteId?: string }): Promise<Cycle[]> {
  let q = supabase
    .from("training_cycles")
    .select("id, athlete_id, name, color, start_date, end_date")
    .order("start_date", { ascending: true });
  if (filter.coachId) q = q.eq("coach_id", filter.coachId);
  if (filter.athleteId) q = q.eq("athlete_id", filter.athleteId);
  const { data } = await q;
  return (data ?? []) as Cycle[];
}

export async function loadTemplates(): Promise<Template[]> {
  const { data } = await supabase
    .from("workout_templates")
    .select("id, coach_id, is_system, name, workout_type, description, distance_km, duration_minutes")
    .order("created_at", { ascending: true });
  return (data ?? []) as Template[];
}

// Zwraca id planu zawodnika (tworzy „Plan główny”, jeśli trener nie ma jeszcze żadnego).
export async function ensurePlanId(coachId: string, athleteId: string): Promise<string | null> {
  const { data } = await supabase
    .from("training_plans")
    .select("id")
    .eq("coach_id", coachId)
    .eq("athlete_id", athleteId)
    .order("created_at", { ascending: true });
  if (data && data.length > 0) return data[0].id;
  const { data: created } = await supabase
    .from("training_plans")
    .insert({ coach_id: coachId, athlete_id: athleteId, name: "Plan główny" })
    .select("id")
    .single();
  return created?.id ?? null;
}

export async function loadPlanIds(filter: { coachId?: string; athleteId?: string }): Promise<Record<string, string>> {
  // zwraca mapę plan_id -> athlete_id
  let q = supabase.from("training_plans").select("id, athlete_id");
  if (filter.coachId) q = q.eq("coach_id", filter.coachId);
  if (filter.athleteId) q = q.eq("athlete_id", filter.athleteId);
  const { data } = await q;
  const map: Record<string, string> = {};
  for (const p of data ?? []) map[p.id] = p.athlete_id;
  return map;
}
