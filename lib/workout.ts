// Wspólne typy, kolory i funkcje pomocnicze dla widoku trenera i zawodnika.

export type WorkoutType =
  | "easy"
  | "tempo"
  | "intervals"
  | "long"
  | "strength"
  | "race"
  | "rest";

export const WORKOUT_TYPES: { value: WorkoutType; label: string; color: string }[] = [
  { value: "easy", label: "Wolne", color: "#2E7D4F" },
  { value: "tempo", label: "Tempo", color: "#C26A12" },
  { value: "intervals", label: "Interwały", color: "#B3261E" },
  { value: "long", label: "Długie", color: "#25507C" },
  { value: "strength", label: "Siła", color: "#6A3F93" },
  { value: "race", label: "Zawody", color: "#8A1C5B" },
  { value: "rest", label: "Odpoczynek", color: "#5E6A65" },
];

export function typeInfo(t: string | null | undefined) {
  return WORKOUT_TYPES.find((x) => x.value === t) ?? WORKOUT_TYPES[0];
}

export type Session = {
  id: string;
  plan_id: string;
  session_date: string; // YYYY-MM-DD
  title: string;
  description: string | null;
  planned_distance_km: number | null;
  planned_duration_minutes: number | null;
  workout_type: WorkoutType;
  published?: boolean;
  group_event_id?: string | null;
  start_time?: string | null; // HH:MM:SS
};

export type SessionLog = {
  id: string;
  session_id: string;
  athlete_id: string;
  actual_distance_km: number | null;
  actual_duration_minutes: number | null;
  rpe: number | null;
  comment: string | null;
  status: "done" | "partial" | "skipped";
  source: "manual" | "strava";
  strava_activity_ids: string[];
  avg_heartrate: number | null;
  elevation_gain_m: number | null;
  created_at: string;
};

export type Comment = {
  id: string;
  session_id: string;
  author_id: string;
  content: string;
  created_at: string;
};

export type Cycle = {
  id: string;
  athlete_id: string;
  name: string;
  color: CycleColor;
  start_date: string;
  end_date: string;
};

export type Template = {
  id: string;
  coach_id: string | null;
  is_system: boolean;
  name: string;
  workout_type: WorkoutType;
  description: string | null;
  distance_km: number | null;
  duration_minutes: number | null;
};

export type CycleColor = "blue" | "purple" | "amber" | "red" | "green" | "grey";

export const CYCLE_COLORS: Record<CycleColor, { bg: string; fg: string; label: string }> = {
  blue: { bg: "#E1EAF3", fg: "#25507C", label: "Niebieski" },
  purple: { bg: "#EEE6F5", fg: "#6A3F93", label: "Fioletowy" },
  amber: { bg: "#FBEBCF", fg: "#7A4504", label: "Bursztynowy" },
  red: { bg: "#F9E1DE", fg: "#9C1F18", label: "Czerwony" },
  green: { bg: "#DDF0E4", fg: "#1B5E37", label: "Zielony" },
  grey: { bg: "#ECEBE5", fg: "#4B5551", label: "Szary" },
};

// ---------- Daty (lokalnie, bez stref czasowych) ----------

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromISO(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (r.getDay() + 6) % 7; // poniedziałek = 0
  r.setDate(r.getDate() - dow);
  return r;
}

// Daty w formacie polskim: 25.12.2026 oraz 25.12
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}
export function fmtDay(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

export function fmtTime(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : "";
}

export const DAY_NAMES = ["Pn", "Wt", "Śr", "Cz", "Pt", "So", "Nd"];
const MONTHS = [
  "stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca",
  "lipca", "sierpnia", "września", "października", "listopada", "grudnia",
];

export function weekLabel(monday: Date): string {
  const sunday = addDays(monday, 6);
  if (monday.getMonth() === sunday.getMonth()) {
    return `${monday.getDate()}–${sunday.getDate()} ${MONTHS[sunday.getMonth()]} ${sunday.getFullYear()}`;
  }
  return `${monday.getDate()} ${MONTHS[monday.getMonth()]} – ${sunday.getDate()} ${MONTHS[sunday.getMonth()]} ${sunday.getFullYear()}`;
}

export function prettyDate(iso: string): string {
  const d = fromISO(iso);
  const names = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];
  return `${names[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

// ---------- Plan a wykonanie ----------

export type ExecState = "done" | "partial" | "skipped" | "missed" | "planned" | "rest";

export function execState(s: Session, log: SessionLog | undefined, todayISO: string): ExecState {
  if (s.workout_type === "rest") return "rest";
  if (log) {
    if (log.status === "skipped") return "skipped";
    if (log.status === "partial") return "partial";
    // „zrobione”, ale wyraźnie krócej niż plan, liczymy jako częściowe
    if (
      s.planned_distance_km &&
      log.actual_distance_km != null &&
      log.actual_distance_km < s.planned_distance_km * 0.8
    ) {
      return "partial";
    }
    return "done";
  }
  return s.session_date < todayISO ? "missed" : "planned";
}

export const EXEC_STYLE: Record<ExecState, { bg: string; fg: string; dot: string; label: string }> = {
  done: { bg: "#DDF0E4", fg: "#1B5E37", dot: "#2E7D4F", label: "Zrobione" },
  partial: { bg: "#FBEBCF", fg: "#7A4504", dot: "#E0A53A", label: "Częściowo" },
  skipped: { bg: "#F9E1DE", fg: "#9C1F18", dot: "#C9372C", label: "Nie wyszło" },
  missed: { bg: "#F9E1DE", fg: "#9C1F18", dot: "#C9372C", label: "Brak wpisu" },
  planned: { bg: "#FFFFFF", fg: "#5E6A65", dot: "#9AA39E", label: "Zaplanowane" },
  rest: { bg: "#ECEBE5", fg: "#5E6A65", dot: "#E4E2DA", label: "Odpoczynek" },
};

export function sessionLoad(log: SessionLog | undefined): number {
  if (!log || log.status === "skipped") return 0;
  if (log.rpe == null || log.actual_duration_minutes == null) return 0;
  return log.rpe * log.actual_duration_minutes;
}

export function fmtKm(n: number): string {
  return `${(Math.round(n * 10) / 10).toString().replace(".", ",")} km`;
}

// Tempo w min/km z dystansu (km) i czasu (min), np. "5:32/km".
export function fmtPace(km: number | null | undefined, min: number | null | undefined): string | null {
  if (!km || !min || km <= 0 || min <= 0) return null;
  const secPerKm = (min * 60) / km;
  const m = Math.floor(secPerKm / 60);
  const sec = Math.round(secPerKm % 60);
  return `${m}:${String(sec === 60 ? 0 : sec).padStart(2, "0")}/km`;
}

export function fmtDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

export function cycleAt(cycles: Cycle[], iso: string): { cycle: Cycle; week: number; weeks: number } | null {
  for (const c of cycles) {
    if (c.start_date <= iso && iso <= c.end_date) {
      const start = startOfWeek(fromISO(c.start_date));
      const end = startOfWeek(fromISO(c.end_date));
      const weeks = Math.round((end.getTime() - start.getTime()) / (7 * 86400000)) + 1;
      const week = Math.round((startOfWeek(fromISO(iso)).getTime() - start.getTime()) / (7 * 86400000)) + 1;
      return { cycle: c, week, weeks };
    }
  }
  return null;
}

// Skala RPE (subiektywna ocena wysiłku 1-10) z opisem w języku zawodnika.
export const RPE_SCALE: { from: number; to: number; label: string; hint: string }[] = [
  { from: 1, to: 2, label: "Bardzo lekko", hint: "swobodna rozmowa, prawie bez wysiłku" },
  { from: 3, to: 4, label: "Lekko", hint: "oddech spokojny, mówisz pełnymi zdaniami" },
  { from: 5, to: 6, label: "Umiarkowanie", hint: "oddech przyspieszony, mówisz krótszymi zdaniami" },
  { from: 7, to: 8, label: "Ciężko", hint: "da się wypowiedzieć kilka słów, wysiłek wyraźnie męczy" },
  { from: 9, to: 9, label: "Bardzo ciężko", hint: "prawie na granicy, mówienie jest trudne" },
  { from: 10, to: 10, label: "Maksymalnie", hint: "wszystko, co masz, nie da się dłużej" },
];

export function rpeLabel(n: number | null | undefined): string {
  if (n == null) return "";
  return RPE_SCALE.find((r) => n >= r.from && n <= r.to)?.label.toLowerCase() ?? "";
}
