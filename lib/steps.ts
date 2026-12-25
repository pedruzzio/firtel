// Budowa treningu z kroków: rozgrzewka, bloki powtórzeń, schłodzenie.
// Wynik: tekst opisu dla zawodnika oraz sumy dystansu i czasu. Struktura nie jest zapisywana w bazie,
// po zapisie trening to zwykły opis, który trener może dalej edytować jako tekst.

export type Step = {
  kind: "dist" | "time";
  value: number; // metry dla "dist", minuty dla "time"
  pace: string; // "4:30" min/km albo pusty
  label: string; // np. "szybko", "trucht"
};
export type Block = { reps: number; steps: Step[] };
export type Structure = { warmup: Step | null; blocks: Block[]; cooldown: Step | null };

export function parsePace(p: string): number | null {
  const m = p.trim().match(/^(\d{1,2})[:.,](\d{2})$/);
  if (!m) return null;
  const sec = Number(m[1]) * 60 + Number(m[2]);
  if (Number(m[2]) > 59 || sec <= 0) return null;
  return sec / 60; // minuty na km
}

export function fmtPaceMin(minPerKm: number): string {
  const s = Math.round(minPerKm * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export type Totals = { km: number; min: number; estimated: boolean };

function stepTotals(s: Step, defaultPace: number): Totals {
  const p = parsePace(s.pace);
  const pace = p ?? defaultPace;
  const est = p == null;
  if (s.kind === "dist") {
    const km = s.value / 1000;
    return { km, min: km * pace, estimated: est };
  }
  return { km: s.value / pace, min: s.value, estimated: est };
}

export function totals(st: Structure, defaultPace: number): Totals {
  const acc: Totals = { km: 0, min: 0, estimated: false };
  const add = (t: Totals, times = 1) => {
    acc.km += t.km * times;
    acc.min += t.min * times;
    if (t.estimated) acc.estimated = true;
  };
  if (st.warmup) add(stepTotals(st.warmup, defaultPace));
  for (const b of st.blocks) for (const s of b.steps) add(stepTotals(s, defaultPace), Math.max(1, b.reps));
  if (st.cooldown) add(stepTotals(st.cooldown, defaultPace));
  return acc;
}

function fmtNum(n: number): string {
  return String(Math.round(n * 100) / 100).replace(".", ",");
}

export function stepText(s: Step): string {
  const amount = s.kind === "dist"
    ? s.value >= 1000 && s.value % 100 === 0 ? `${fmtNum(s.value / 1000)} km` : `${Math.round(s.value)} m`
    : `${fmtNum(s.value)} min`;
  const pace = parsePace(s.pace) != null ? ` w tempie ${s.pace}/km` : "";
  const label = s.label.trim() ? ` (${s.label.trim()})` : "";
  return `${amount}${pace}${label}`;
}

export function toText(st: Structure): string {
  const lines: string[] = [];
  if (st.warmup) lines.push(`Rozgrzewka: ${stepText(st.warmup)}`);
  for (const b of st.blocks) {
    if (b.steps.length === 0) continue;
    const inner = b.steps.map(stepText).join(", potem ");
    lines.push(b.reps > 1 ? `${b.reps} × [${inner}]` : inner);
  }
  if (st.cooldown) lines.push(`Schłodzenie: ${stepText(st.cooldown)}`);
  return lines.join("\n");
}

export const emptyStep = (): Step => ({ kind: "dist", value: 1000, pace: "", label: "" });
export const emptyStructure = (): Structure => ({
  warmup: { kind: "time", value: 10, pace: "", label: "spokojnie" },
  blocks: [{ reps: 5, steps: [{ kind: "dist", value: 1000, pace: "", label: "szybko" }, { kind: "time", value: 2, pace: "", label: "trucht" }] }],
  cooldown: { kind: "time", value: 10, pace: "", label: "spokojnie" },
});
