import { WorkoutType } from "@/lib/workout";

// Czysta logika kreatora planu: objętość tygodni i rozkład treningów w tygodniu.
// Kreator tylko proponuje. Trener może zmienić każdy trening przed zapisaniem.

export type QualityMode = "alternate" | "tempo" | "intervals" | "none";

export type VolumeInput = {
  weeks: number;
  startKm: number;
  progressionPct: number; // wzrost tygodnia „budującego” względem poprzedniego
  lightEvery: number; // co który tydzień lżejszy (4 = schemat 3+1); 0 = bez lżejszych
  lightPct: number; // o ile procent mniej w tygodniu lżejszym
  capKm: number | null; // sufit objętości tygodnia
  lightLast?: boolean; // ostatni tydzień lżejszy (np. przed startem)
};

export type WeekVolume = { km: number; light: boolean };

export function roundKm(x: number): number {
  return Math.round(x * 2) / 2;
}

export function weeklyVolumes(v: VolumeInput): WeekVolume[] {
  const out: WeekVolume[] = [];
  let base = v.startKm; // objętość ostatniego tygodnia budującego
  let builds = 0;
  for (let i = 0; i < v.weeks; i++) {
    const isLightByCycle = v.lightEvery > 1 && (i + 1) % v.lightEvery === 0;
    const isLightLast = !!v.lightLast && i === v.weeks - 1 && v.weeks > 1;
    if (isLightByCycle || isLightLast) {
      out.push({ km: roundKm(base * (1 - v.lightPct / 100)), light: true });
      continue;
    }
    if (builds > 0) base = base * (1 + v.progressionPct / 100);
    if (v.capKm != null && base > v.capKm) base = v.capKm;
    builds++;
    out.push({ km: roundKm(base), light: false });
  }
  return out;
}

export type PlannedCell = {
  type: WorkoutType;
  km: number | null;
};

// Rozkład kilometrów na dni treningowe (0 = poniedziałek … 6 = niedziela).
export function buildWeek(
  km: number,
  days: number[],
  longDow: number,
  qualityDow: number | null,
  qualityType: "tempo" | "intervals" | null
): (PlannedCell | null)[] {
  const cells: (PlannedCell | null)[] = Array(7).fill(null);
  const sorted = [...days].sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return cells;
  const hasLong = sorted.includes(longDow);
  const hasQuality = qualityDow != null && qualityType != null && qualityDow !== longDow && sorted.includes(qualityDow);

  let longShare = 0;
  let qualityShare = 0;
  if (hasLong) longShare = n === 1 ? 1 : n === 2 ? 0.6 : n === 3 ? 0.4 : 0.3;
  if (hasQuality) qualityShare = n <= 2 ? 0.4 : 0.2;
  const easyDays = sorted.filter((d) => !(hasLong && d === longDow) && !(hasQuality && d === qualityDow));
  const easyShare = easyDays.length > 0 ? (1 - longShare - qualityShare) / easyDays.length : 0;

  for (const d of sorted) {
    if (hasLong && d === longDow) cells[d] = { type: "long", km: Math.max(1, roundKm(km * longShare)) };
    else if (hasQuality && d === qualityDow) cells[d] = { type: qualityType as "tempo" | "intervals", km: Math.max(1, roundKm(km * qualityShare)) };
    else cells[d] = { type: "easy", km: Math.max(1, roundKm(km * easyShare)) };
  }
  return cells;
}

export function qualityForWeek(mode: QualityMode, weekIndex: number): "tempo" | "intervals" | null {
  if (mode === "none") return null;
  if (mode === "tempo") return "tempo";
  if (mode === "intervals") return "intervals";
  return weekIndex % 2 === 0 ? "tempo" : "intervals";
}

// Domyślny dzień jakości: trzy dni przed długim, a gdy go nie ma, pierwszy dzień treningowy inny niż długi.
export function suggestQualityDow(days: number[], longDow: number): number | null {
  const others = days.filter((d) => d !== longDow).sort((a, b) => a - b);
  if (others.length < 2) return null;
  const want = (longDow + 4) % 7; // np. długie w niedzielę (6) -> czwartek (3)
  if (others.includes(want)) return want;
  return others[Math.floor(others.length / 2)];
}

export function autoTitle(type: WorkoutType, km: number | null): string {
  const k = km ? ` ${String(Math.round(km * 10) / 10).replace(".", ",")} km` : "";
  switch (type) {
    case "easy": return `Spokojny bieg${k}`;
    case "long": return `Długie bieganie${k}`;
    case "tempo": return `Tempo${k ? "," + k : ""}`;
    case "intervals": return `Interwały${k ? "," + k : ""}`;
    case "strength": return "Siła";
    case "race": return "Zawody";
    default: return "Odpoczynek";
  }
}
