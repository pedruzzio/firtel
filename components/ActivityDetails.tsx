"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { ActivityDetails as Details, fmtClock, fmtPaceSec, Lap, Series, Split } from "@/lib/details";

const GREEN = "#0E6B5B";
const RED = "#C2410C";
const GREY = "#D9D7CE";

function percentile(arr: number[], p: number): number {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * p)))];
}

// ---------------- wykresy ----------------
function Charts({ s }: { s: Series }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, PAD_L = 40, PAD_R = 8;
  const n = s.d.length;
  const maxD = s.d[n - 1] || 1;
  const x = (d: number) => PAD_L + ((W - PAD_L - PAD_R) * d) / maxD;

  const paces = s.pace.filter((v): v is number => v != null);
  const hrs = s.hr.filter((v): v is number => v != null);
  const alts = s.alt.filter((v): v is number => v != null);

  // tempo: oś odwrócona (szybciej = wyżej), obcinamy skrajne wartości
  const pLo = paces.length ? percentile(paces, 0.03) : 240;
  const pHi = paces.length ? percentile(paces, 0.97) : 420;
  const H1 = 150, T1 = 10, B1 = H1 - 18;
  const yPace = (v: number) => T1 + ((Math.min(Math.max(v, pLo), pHi) - pLo) / Math.max(1, pHi - pLo)) * (B1 - T1);

  const aLo = alts.length ? Math.min(...alts) : 0;
  const aHi = alts.length ? Math.max(...alts) : 1;
  const yAlt = (v: number) => B1 - ((v - aLo) / Math.max(5, aHi - aLo)) * (B1 - T1) * 0.45;

  const hLo = hrs.length ? Math.min(...hrs) - 3 : 100;
  const hHi = hrs.length ? Math.max(...hrs) + 3 : 190;
  const H2 = 120, T2 = 10, B2 = H2 - 18;
  const yHr = (v: number) => B2 - ((v - hLo) / Math.max(1, hHi - hLo)) * (B2 - T2);

  const line = (vals: (number | null)[], y: (v: number) => number) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(s.d[i]).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const altArea = alts.length
    ? `M${x(s.d[0])},${B1} ` +
      s.alt.map((v, i) => `L${x(s.d[i]).toFixed(1)},${(v != null ? yAlt(v) : B1).toFixed(1)}`).join(" ") +
      ` L${x(s.d[n - 1])},${B1} Z`
    : "";

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const d = ((px - PAD_L) / (W - PAD_L - PAD_R)) * maxD;
    let best = 0, bd = Infinity;
    for (let i = 0; i < n; i++) { const dd = Math.abs(s.d[i] - d); if (dd < bd) { bd = dd; best = i; } }
    setHover(best);
  }

  const ticks: number[] = [];
  const stepKm = maxD > 25 ? 5 : maxD > 10 ? 2 : 1;
  for (let k = 0; k <= maxD; k += stepKm) ticks.push(k);

  const hv = hover != null ? hover : null;
  const readout =
    hv != null
      ? `km ${s.d[hv].toFixed(2).replace(".", ",")}  ·  tempo ${fmtPaceSec(s.pace[hv])}/km  ·  tętno ${s.hr[hv] ?? "-"}  ·  wys. ${s.alt[hv] != null ? Math.round(s.alt[hv]!) + " m" : "-"}`
      : "Przesuń palcem lub myszką po wykresie";

  const common = { viewBox: `0 0 ${W} `, onPointerMove: onMove, onPointerLeave: () => setHover(null), style: { touchAction: "pan-y" as const } };

  return (
    <div className="space-y-1">
      <div className="text-xs text-muted tabular-nums h-4">{readout}</div>

      {paces.length > 0 && (
        <svg {...common} viewBox={`0 0 ${W} ${H1}`} className="w-full" role="img" aria-label="Wykres tempa">
          <text x={0} y={12} fontSize="10" fill="#5E6A65">tempo</text>
          {altArea && <path d={altArea} fill={GREY} opacity={0.55} />}
          <line x1={PAD_L} x2={W - PAD_R} y1={T1} y2={T1} stroke="#E4E2DA" />
          <line x1={PAD_L} x2={W - PAD_R} y1={B1} y2={B1} stroke="#E4E2DA" />
          <text x={PAD_L - 4} y={T1 + 4} fontSize="10" textAnchor="end" fill="#5E6A65">{fmtPaceSec(pLo)}</text>
          <text x={PAD_L - 4} y={B1 + 3} fontSize="10" textAnchor="end" fill="#5E6A65">{fmtPaceSec(pHi)}</text>
          <path d={line(s.pace, yPace)} fill="none" stroke={GREEN} strokeWidth={2} strokeLinejoin="round" />
          {ticks.map((k) => (
            <text key={k} x={x(k)} y={H1 - 3} fontSize="10" textAnchor="middle" fill="#5E6A65">{k}</text>
          ))}
          {hv != null && <line x1={x(s.d[hv])} x2={x(s.d[hv])} y1={T1} y2={B1} stroke="#1C2321" strokeDasharray="3 3" />}
        </svg>
      )}

      {hrs.length > 0 && (
        <svg {...common} viewBox={`0 0 ${W} ${H2}`} className="w-full" role="img" aria-label="Wykres tętna">
          <text x={0} y={12} fontSize="10" fill="#5E6A65">tętno</text>
          <line x1={PAD_L} x2={W - PAD_R} y1={T2} y2={T2} stroke="#E4E2DA" />
          <line x1={PAD_L} x2={W - PAD_R} y1={B2} y2={B2} stroke="#E4E2DA" />
          <text x={PAD_L - 4} y={T2 + 4} fontSize="10" textAnchor="end" fill="#5E6A65">{Math.round(hHi)}</text>
          <text x={PAD_L - 4} y={B2 + 3} fontSize="10" textAnchor="end" fill="#5E6A65">{Math.round(hLo)}</text>
          <path d={line(s.hr, yHr)} fill="none" stroke={RED} strokeWidth={2} strokeLinejoin="round" />
          {ticks.map((k) => (
            <text key={k} x={x(k)} y={H2 - 3} fontSize="10" textAnchor="middle" fill="#5E6A65">{k} km</text>
          ))}
          {hv != null && <line x1={x(s.d[hv])} x2={x(s.d[hv])} y1={T2} y2={B2} stroke="#1C2321" strokeDasharray="3 3" />}
        </svg>
      )}
    </div>
  );
}

// ---------------- tabela kilometrów ----------------
function SplitsTable({ splits }: { splits: Split[] }) {
  const rows = splits.filter((s) => s.distance > 50 && s.time > 0);
  const paces = rows.map((s) => (s.time / s.distance) * 1000);
  const fast = Math.min(...paces), slow = Math.max(...paces);
  const bestIdx = paces.indexOf(fast);
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[2.2rem_3.4rem_1fr_2.6rem_2.6rem] gap-2 text-[11px] text-muted px-1">
        <div>km</div><div>tempo</div><div></div><div className="text-right">tętno</div><div className="text-right">wys.</div>
      </div>
      {rows.map((s, i) => {
        const p = paces[i];
        const w = slow === fast ? 100 : 40 + ((slow - p) / (slow - fast)) * 60;
        const partial = s.distance < 950;
        return (
          <div key={s.km} className="grid grid-cols-[2.2rem_3.4rem_1fr_2.6rem_2.6rem] gap-2 items-center text-sm px-1 tabular-nums">
            <div className="text-muted">{partial ? (s.distance / 1000).toFixed(1).replace(".", ",") : s.km}</div>
            <div className="font-semibold">{fmtPaceSec(p)}</div>
            <div className="h-3 rounded bg-[#ECEBE5] overflow-hidden">
              <div className="h-full rounded" style={{ width: `${w}%`, background: i === bestIdx ? GREEN : "#7FB5A8" }} />
            </div>
            <div className="text-right">{s.hr ?? "-"}</div>
            <div className="text-right text-muted">{s.elev != null ? (s.elev > 0 ? "+" : "") + Math.round(s.elev) : "-"}</div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- okrążenia (np. interwały) ----------------
function LapsTable({ laps }: { laps: Lap[] }) {
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-[1fr_3.6rem_3.4rem_3.4rem_2.6rem] gap-2 text-[11px] text-muted px-1">
        <div>odcinek</div><div className="text-right">dystans</div><div className="text-right">czas</div><div className="text-right">tempo</div><div className="text-right">tętno</div>
      </div>
      {laps.map((l) => (
        <div key={l.idx} className="grid grid-cols-[1fr_3.6rem_3.4rem_3.4rem_2.6rem] gap-2 text-sm px-1 tabular-nums">
          <div className="truncate text-muted">{l.idx}</div>
          <div className="text-right">{l.distance >= 1000 ? (l.distance / 1000).toFixed(2).replace(".", ",") + " km" : Math.round(l.distance) + " m"}</div>
          <div className="text-right">{fmtClock(l.time)}</div>
          <div className="text-right font-semibold">{l.distance > 0 ? fmtPaceSec((l.time / l.distance) * 1000) : "-"}</div>
          <div className="text-right">{l.hr ?? "-"}</div>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2">
      <div className="text-[11px] text-muted">{label}</div>
      <div className="font-bold tabular-nums">{value}</div>
    </div>
  );
}

function insights(d: Details): string[] {
  const out: string[] = [];
  const full = (d.splits ?? []).filter((s) => s.distance >= 950 && s.time > 0);
  if (full.length >= 4) {
    const h = Math.floor(full.length / 2);
    const avg = (a: Split[]) => a.reduce((n, s) => n + s.time, 0) / a.length;
    const p1 = avg(full.slice(0, h)), p2 = avg(full.slice(full.length - h));
    const diff = Math.round(p2 - p1);
    out.push(
      `Pierwsza połowa ${fmtPaceSec(p1)}/km, druga ${fmtPaceSec(p2)}/km` +
        (Math.abs(diff) <= 3 ? " (równe tempo)" : diff < 0 ? ` (negative split, ${Math.abs(diff)} s/km szybciej)` : ` (spowolnienie o ${diff} s/km)`)
    );
    const hr1 = full.slice(0, h).map((s) => s.hr).filter((v): v is number => v != null);
    const hr2 = full.slice(full.length - h).map((s) => s.hr).filter((v): v is number => v != null);
    if (hr1.length && hr2.length) {
      const m = (a: number[]) => a.reduce((n, v) => n + v, 0) / a.length;
      const drift = Math.round(m(hr2) - m(hr1));
      out.push(`Tętno: ${Math.round(m(hr1))} w pierwszej połowie, ${Math.round(m(hr2))} w drugiej (${drift >= 0 ? "+" : ""}${drift})`);
    }
  }
  return out;
}

// ---------------- główny komponent ----------------
export default function ActivityDetails({
  athleteId,
  activityIds,
  isOwner,
}: {
  athleteId: string;
  activityIds: string[];
  isOwner: boolean; // tylko zawodnik może dociągnąć brakujące dane ze Stravy
}) {
  const [items, setItems] = useState<Details[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "fetching" | "error" | "missing">("loading");
  const [sel, setSel] = useState(0);
  const key = activityIds.join(",");

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("strava_activity_details")
      .select("strava_activity_id, summary, splits, laps, series")
      .eq("athlete_id", athleteId)
      .in("strava_activity_id", activityIds);
    return (data ?? []) as Details[];
  }, [athleteId, key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    (async () => {
      setState("loading");
      let rows = await load();
      if (!alive) return;
      const missing = activityIds.filter((id) => !rows.some((r) => r.strava_activity_id === id));
      if (missing.length > 0 && isOwner) {
        setState("fetching");
        try {
          const { data: sess } = await supabase.auth.getSession();
          const res = await fetch("/api/strava/details", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess.session?.access_token}` },
            body: JSON.stringify({ activityIds: missing }),
          });
          if (!res.ok) throw new Error(String(res.status));
          rows = await load();
        } catch {
          if (alive) setState("error");
          return;
        }
      }
      if (!alive) return;
      setItems(rows);
      setSel(0);
      setState(rows.length > 0 ? "ready" : "missing");
    })();
    return () => { alive = false; };
  }, [key, isOwner, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = items?.[sel];
  const tips = useMemo(() => (d ? insights(d) : []), [d]);
  const showLaps = useMemo(() => {
    const l = d?.laps ?? [];
    if (l.length < 2) return false;
    // okrążenia automatyczne co 1 km są tożsame z podziałem na kilometry
    return l.slice(0, -1).some((x) => Math.abs(x.distance - 1000) > 60);
  }, [d]);

  if (state === "loading" || state === "fetching")
    return <p className="text-sm text-muted">{state === "fetching" ? "Pobieram przebieg treningu ze Stravy..." : "Ładuję przebieg..."}</p>;
  if (state === "error")
    return <p className="text-sm text-muted">Nie udało się pobrać przebiegu ze Stravy. Spróbuj ponownie później.</p>;
  if (state === "missing" || !d)
    return <p className="text-sm text-muted">Przebieg treningu nie jest jeszcze dostępny. Pojawi się po otwarciu tego wpisu przez zawodnika.</p>;

  const sm = d.summary;
  return (
    <div className="space-y-3">
      {items && items.length > 1 && (
        <div className="flex gap-1.5 flex-wrap">
          {items.map((it, i) => (
            <button key={it.strava_activity_id} onClick={() => setSel(i)}
              className={`text-xs font-semibold px-2.5 py-1 rounded-full ${i === sel ? "bg-brand-600 text-white" : "bg-paper text-muted"}`}>
              {it.summary?.name ?? `Aktywność ${i + 1}`}
            </button>
          ))}
        </div>
      )}
      {sm && (
        <div className="grid grid-cols-3 gap-2 text-sm">
          <Stat label="Czas ruchu" value={sm.movingTime ? fmtClock(sm.movingTime) : "-"} />
          <Stat label="Tempo śr." value={sm.distance && sm.movingTime ? fmtPaceSec((sm.movingTime / sm.distance) * 1000) + "/km" : "-"} />
          <Stat label="Tętno śr./max" value={sm.avgHr ? `${Math.round(sm.avgHr)} / ${sm.maxHr ? Math.round(sm.maxHr) : "-"}` : "-"} />
          <Stat label="Przewyższenie" value={sm.elevGain != null ? `${Math.round(sm.elevGain)} m` : "-"} />
          <Stat label="Kadencja" value={sm.cadence ? `${sm.cadence} /min` : "-"} />
          <Stat label="Kalorie" value={sm.calories ? `${Math.round(sm.calories)}` : "-"} />
        </div>
      )}
      {tips.length > 0 && (
        <div className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-700 space-y-0.5">
          {tips.map((t) => <div key={t}>{t}</div>)}
        </div>
      )}
      {d.series && <Charts s={d.series} />}
      {d.splits && d.splits.length > 0 && (
        <div>
          <div className="text-sm font-bold mb-1">Podział na kilometry</div>
          <SplitsTable splits={d.splits} />
        </div>
      )}
      {showLaps && d.laps && (
        <div>
          <div className="text-sm font-bold mb-1">Okrążenia (lap)</div>
          <LapsTable laps={d.laps} />
        </div>
      )}
      {(sm?.gear || sm?.device) && (
        <p className="text-xs text-muted">{[sm?.gear, sm?.device].filter(Boolean).join(" · ")}</p>
      )}
      <p className="text-xs text-muted">Dane: Strava.</p>
    </div>
  );
}
