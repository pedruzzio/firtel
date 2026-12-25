// Szczegóły aktywności ze Stravy: typy + budowa zwartego zapisu z odpowiedzi API.

export type Split = {
  km: number;          // numer kilometra (1, 2, ...)
  distance: number;    // metry (ostatni split bywa krótszy niż 1000)
  time: number;        // sekundy ruchu
  hr: number | null;
  elev: number | null; // różnica wysokości w metrach
};

export type Lap = {
  idx: number;
  name: string;
  distance: number;
  time: number;
  hr: number | null;
  maxHr: number | null;
  elev: number | null;
  cadence: number | null; // kroki/min
};

export type Series = {
  d: number[];            // dystans w km
  t: number[];            // czas w sekundach
  pace: (number | null)[]; // sekundy na km
  hr: (number | null)[];
  alt: (number | null)[];
};

export type Summary = {
  name: string | null;
  movingTime: number | null;
  elapsedTime: number | null;
  distance: number | null;      // metry
  avgHr: number | null;
  maxHr: number | null;
  cadence: number | null;       // kroki/min
  elevGain: number | null;
  calories: number | null;
  gear: string | null;
  device: string | null;
};

export type ActivityDetails = {
  strava_activity_id: string;
  summary: Summary | null;
  splits: Split[] | null;
  laps: Lap[] | null;
  series: Series | null;
};

const round = (n: number, p = 1) => Math.round(n * 10 ** p) / 10 ** p;
const num = (v: any): number | null => (typeof v === "number" && isFinite(v) ? v : null);

export function buildDetails(act: any, streams: any | null): Omit<ActivityDetails, "strava_activity_id"> {
  const splits: Split[] | null = Array.isArray(act?.splits_metric)
    ? act.splits_metric.map((s: any, i: number) => ({
        km: s.split ?? i + 1,
        distance: round(s.distance ?? 0, 0),
        time: s.moving_time ?? s.elapsed_time ?? 0,
        hr: num(s.average_heartrate) != null ? round(s.average_heartrate, 0) : null,
        elev: num(s.elevation_difference) != null ? round(s.elevation_difference, 1) : null,
      }))
    : null;

  const laps: Lap[] | null = Array.isArray(act?.laps)
    ? act.laps.map((l: any, i: number) => ({
        idx: l.lap_index ?? i + 1,
        name: l.name ?? `Lap ${i + 1}`,
        distance: round(l.distance ?? 0, 0),
        time: l.moving_time ?? l.elapsed_time ?? 0,
        hr: num(l.average_heartrate) != null ? round(l.average_heartrate, 0) : null,
        maxHr: num(l.max_heartrate) != null ? round(l.max_heartrate, 0) : null,
        elev: num(l.total_elevation_gain) != null ? round(l.total_elevation_gain, 0) : null,
        cadence: num(l.average_cadence) != null ? round(l.average_cadence * 2, 0) : null,
      }))
    : null;

  // Strumienie: wygładzamy i zmniejszamy do maks. ~240 punktów.
  let series: Series | null = null;
  const dist: number[] | undefined = streams?.distance?.data;
  const time: number[] | undefined = streams?.time?.data;
  if (dist && time && dist.length > 10) {
    const vel: number[] | undefined = streams?.velocity_smooth?.data;
    const hr: number[] | undefined = streams?.heartrate?.data;
    const alt: number[] | undefined = streams?.altitude?.data;
    const n = dist.length;
    const target = 240;
    const step = Math.max(1, Math.floor(n / target));
    const d: number[] = [], t: number[] = [];
    const pace: (number | null)[] = [], h: (number | null)[] = [], a: (number | null)[] = [];
    for (let i = 0; i < n; i += step) {
      const end = Math.min(n, i + step);
      const avg = (arr: number[] | undefined) => {
        if (!arr) return null;
        let s = 0, c = 0;
        for (let j = i; j < end; j++) if (typeof arr[j] === "number") { s += arr[j]; c++; }
        return c ? s / c : null;
      };
      const v = avg(vel);
      d.push(round(dist[i] / 1000, 3));
      t.push(time[i]);
      pace.push(v && v > 0.8 ? round(1000 / v, 0) : null); // < 0.8 m/s traktujemy jako postój
      const hv = avg(hr);
      h.push(hv != null ? round(hv, 0) : null);
      const av = avg(alt);
      a.push(av != null ? round(av, 1) : null);
    }
    series = { d, t, pace, hr: h, alt: a };
  }

  const summary: Summary = {
    name: act?.name ?? null,
    movingTime: num(act?.moving_time),
    elapsedTime: num(act?.elapsed_time),
    distance: num(act?.distance),
    avgHr: num(act?.average_heartrate),
    maxHr: num(act?.max_heartrate),
    cadence: num(act?.average_cadence) != null ? round(act.average_cadence * 2, 0) : null,
    elevGain: num(act?.total_elevation_gain),
    calories: num(act?.calories),
    gear: act?.gear?.name ?? null,
    device: act?.device_name ?? null,
  };

  return { summary, splits, laps, series };
}

// ---- formatowanie ----
export function fmtClock(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
    : `${m}:${String(r).padStart(2, "0")}`;
}

/** Tempo "5:32" z sekund na km. */
export function fmtPaceSec(secPerKm: number | null | undefined): string {
  if (!secPerKm || !isFinite(secPerKm)) return "-";
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
