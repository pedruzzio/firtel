// Pomocnicze funkcje profilu: czasy, dystanse, tempo, wiek.

export type AthleteProfile = {
  athlete_id: string;
  goal_name: string | null;
  goal_date: string | null;
  goal_distance_km: number | null;
  goal_target_sec: number | null;
  goal_note: string | null;
  available_days: number[];
  availability_note: string | null;
  birth_year: number | null;
  hr_max: number | null;
  hr_rest: number | null;
  weight_kg: number | null;
  injuries: string | null;
  health_consent_at: string | null;
};

export type PersonalBest = {
  id: string;
  athlete_id: string;
  added_by: string;
  distance_m: number;
  time_sec: number;
  achieved_on: string | null;
  event_name: string | null;
};

export type CoachProfileRow = {
  coach_id: string;
  bio: string | null;
  coaching_since: number | null;
  education: string | null;
  certifications: string | null;
  specializations: string | null;
  city: string | null;
  links: string | null;
};

export const ATHLETE_PROFILE_COLS =
  "athlete_id, goal_name, goal_date, goal_distance_km, goal_target_sec, goal_note, available_days, availability_note, birth_year, hr_max, hr_rest, weight_kg, injuries, health_consent_at";
export const COACH_PROFILE_COLS = "coach_id, bio, coaching_since, education, certifications, specializations, city, links";

export const DISTANCE_PRESETS: { label: string; m: number }[] = [
  { label: "1 km", m: 1000 },
  { label: "3 km", m: 3000 },
  { label: "5 km", m: 5000 },
  { label: "10 km", m: 10000 },
  { label: "Półmaraton", m: 21098 },
  { label: "Maraton", m: 42195 },
];

export function distanceLabel(m: number): string {
  const p = DISTANCE_PRESETS.find((d) => Math.abs(d.m - m) <= 5);
  if (p) return p.label;
  return `${String(Math.round((m / 1000) * 100) / 100).replace(".", ",")} km`;
}

// "25:30" -> 1530, "1:45:10" -> 6310, "mm:ss" albo "h:mm:ss". Zwraca null, gdy zapis jest niepoprawny.
export function parseDuration(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const parts = t.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (parts.length === 2) {
    if (nums[1] > 59) return null;
    const v = nums[0] * 60 + nums[1];
    return v > 0 ? v : null;
  }
  if (nums[1] > 59 || nums[2] > 59) return null;
  const v = nums[0] * 3600 + nums[1] * 60 + nums[2];
  return v > 0 ? v : null;
}

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// Tempo w min:ss na km z czasu w sekundach i dystansu w km.
export function paceFrom(sec: number, km: number): string | null {
  if (!sec || !km) return null;
  const p = Math.round(sec / km);
  return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}/km`;
}

export function ageFrom(birthYear: number | null, now = new Date()): number | null {
  return birthYear ? now.getFullYear() - birthYear : null;
}

export function daysUntil(iso: string, todayISO: string): number {
  const [y1, m1, d1] = iso.split("-").map(Number);
  const [y2, m2, d2] = todayISO.split("-").map(Number);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}
