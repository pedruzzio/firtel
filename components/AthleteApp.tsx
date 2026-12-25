"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import StravaConnect from "@/components/StravaConnect";
import { btnGhost, btnPrimary, CommentThread, inputCls, TypeBadge } from "@/components/shared";
import { loadCycles, loadPlanIds, loadRange, RangeData } from "@/lib/data";
import {
  addDays, Comment, Cycle, CYCLE_COLORS, cycleAt, DAY_NAMES, EXEC_STYLE, execState,
  fmtDuration, fmtKm, prettyDate, Session, SessionLog, sessionLoad, startOfWeek, toISO,
  typeInfo, weekLabel,
} from "@/lib/workout";

export type AthleteProfile = { id: string; first_name: string | null };

type Activity = { id: string; activity_date: string; distance_km: number | null; duration_minutes: number | null; activity_type: string | null };
type Tab = "today" | "calendar" | "me";

// ------------------------------------------------------------------
// Karta treningu z wpisem wyniku
// ------------------------------------------------------------------
function SessionCard({
  session, log, comments, meId, coachName, activities, todayISO, onChanged, onComment,
}: {
  session: Session;
  log: SessionLog | undefined;
  comments: Comment[];
  meId: string;
  coachName: string;
  activities: Activity[];
  todayISO: string;
  onChanged: () => void;
  onComment: (c: Comment) => void;
}) {
  const t = typeInfo(session.workout_type);
  const [status, setStatus] = useState<"done" | "partial" | "skipped">(log?.status ?? "done");
  const [distance, setDistance] = useState(
    log?.actual_distance_km?.toString() ?? session.planned_distance_km?.toString() ?? ""
  );
  const [duration, setDuration] = useState(
    log?.actual_duration_minutes?.toString() ?? session.planned_duration_minutes?.toString() ?? ""
  );
  const [rpe, setRpe] = useState<number | null>(log?.rpe ?? null);
  const [note, setNote] = useState(log?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const stravaMatch = activities.find((a) => a.activity_date === session.session_date && a.distance_km);
  const isRest = session.workout_type === "rest";
  const state = execState(session, log, todayISO);

  async function save() {
    setBusy(true);
    setMsg(null);
    const payload = {
      session_id: session.id,
      athlete_id: meId,
      status,
      actual_distance_km: status === "skipped" || !distance ? null : Number(distance.replace(",", ".")),
      actual_duration_minutes: status === "skipped" || !duration ? null : Number(duration),
      rpe,
      comment: note.trim() || null,
    };
    const res = log
      ? await supabase.from("session_logs").update(payload).eq("id", log.id)
      : await supabase.from("session_logs").insert(payload);
    setBusy(false);
    if (res.error) {
      setMsg("Nie udało się zapisać: " + res.error.message);
      return;
    }
    setMsg("Zapisane!");
    onChanged();
  }

  return (
    <section className="bg-white border border-line rounded-2xl overflow-hidden" style={{ boxShadow: `inset 0 5px 0 ${t.color}` }}>
      <div className="p-4 pt-5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <TypeBadge type={session.workout_type} />
          <span className="text-xs text-muted">{prettyDate(session.session_date)}</span>
        </div>
        <h3 className="text-2xl font-bold tracking-tight">{session.title}</h3>
        {session.description && <p className="text-[#3A4540] whitespace-pre-line">{session.description}</p>}
        {(session.planned_distance_km || session.planned_duration_minutes) && (
          <p className="text-sm text-muted">
            {[session.planned_distance_km ? `Razem ${fmtKm(session.planned_distance_km)}` : null,
              session.planned_duration_minutes ? `ok. ${session.planned_duration_minutes} min` : null]
              .filter(Boolean).join(" · ")}
          </p>
        )}
        {state !== "planned" && state !== "rest" && (
          <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ background: EXEC_STYLE[state].bg, color: EXEC_STYLE[state].fg }}>
            {EXEC_STYLE[state].label}
          </span>
        )}
      </div>

      {!isRest && (
        <div className="border-t border-line p-4 space-y-3">
          <div className="font-bold">Jak poszło?</div>
          <div className="grid grid-cols-3 gap-2">
            {([["done", "Zrobione"], ["partial", "Częściowo"], ["skipped", "Nie wyszło"]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setStatus(k)}
                className={`min-h-[44px] rounded-xl font-semibold text-sm border ${
                  status === k ? "bg-brand-600 text-white border-brand-600" : "bg-white border-[#D5D3CA]"}`}>
                {label}
              </button>
            ))}
          </div>

          {status !== "skipped" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">Dystans (km)</label>
                  <input className={inputCls} inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1">Czas (min)</label>
                  <input className={inputCls} inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
                </div>
              </div>
              {stravaMatch && (
                <button
                  onClick={() => {
                    setDistance(stravaMatch.distance_km?.toString() ?? "");
                    setDuration(stravaMatch.duration_minutes?.toString() ?? "");
                  }}
                  className="w-full text-left rounded-xl bg-brand-50 text-brand-700 px-3 py-2 text-sm font-semibold"
                >
                  Wstaw dane ze Stravy: {stravaMatch.distance_km ? fmtKm(Number(stravaMatch.distance_km)) : ""}
                  {stravaMatch.duration_minutes ? ` · ${stravaMatch.duration_minutes} min` : ""}
                </button>
              )}
            </>
          )}

          <div>
            <div className="text-sm text-muted mb-1">Jak ciężko? (RPE 1–10)</div>
            <div className="grid grid-cols-10 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button key={n} onClick={() => setRpe(rpe === n ? null : n)} aria-label={`RPE ${n}`}
                  className={`min-h-[40px] rounded-lg text-sm font-semibold border ${
                    rpe === n ? "bg-brand-600 text-white border-brand-600" : "bg-white border-[#D5D3CA]"}`}>
                  {n}
                </button>
              ))}
            </div>
            <div className="flex justify-between text-xs text-muted mt-1"><span>łatwo</span><span>maksymalnie</span></div>
          </div>

          <textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Notatka dla trenera (opcjonalnie)" />
          <button onClick={save} disabled={busy} className={`${btnPrimary} w-full min-h-[46px]`}>
            {log ? "Zaktualizuj wynik" : "Zapisz wynik"}
          </button>
          {msg && <p className="text-sm text-muted">{msg}</p>}
        </div>
      )}

      <div className="border-t border-line p-4 space-y-2">
        <div className="font-bold text-sm">Rozmowa z trenerem</div>
        <CommentThread sessionId={session.id} comments={comments} meId={meId} otherName={coachName} onPosted={onComment} />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------
// Główny komponent
// ------------------------------------------------------------------
export default function AthleteApp({ profile, onLogout }: { profile: AthleteProfile; onLogout: () => void }) {
  const todayISO = toISO(new Date());
  const [tab, setTab] = useState<Tab>("today");
  const [data, setData] = useState<RangeData>({ sessions: [], logs: {}, comments: {} });
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [coachName, setCoachName] = useState("Trener");
  const [loaded, setLoaded] = useState(false);
  const [monday, setMonday] = useState(startOfWeek(new Date()));
  const [openId, setOpenId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const planMap = await loadPlanIds({ athleteId: profile.id });
    const d = await loadRange(Object.keys(planMap), toISO(addDays(new Date(), -56)), toISO(addDays(new Date(), 120)));
    setData(d);
    setLoaded(true);
  }, [profile.id]);

  useEffect(() => {
    reload();
    loadCycles({ athleteId: profile.id }).then(setCycles);
    supabase
      .from("strava_activities")
      .select("id, activity_date, distance_km, duration_minutes, activity_type")
      .eq("athlete_id", profile.id)
      .order("activity_date", { ascending: false })
      .limit(40)
      .then(({ data: a }) => setActivities((a ?? []) as Activity[]));
    supabase
      .from("coach_athlete_links")
      .select("profiles!coach_athlete_links_coach_id_fkey(first_name)")
      .eq("athlete_id", profile.id)
      .eq("status", "active")
      .maybeSingle()
      .then(({ data: l }) => {
        const n = (l as any)?.profiles?.first_name;
        if (n) setCoachName(n);
      });
  }, [profile.id, reload]);

  function addComment(c: Comment) {
    setData((p) => ({ ...p, comments: { ...p.comments, [c.session_id]: [...(p.comments[c.session_id] ?? []), c] } }));
  }

  const card = (s: Session) => (
    <SessionCard
      key={s.id}
      session={s}
      log={data.logs[s.id]}
      comments={data.comments[s.id] ?? []}
      meId={profile.id}
      coachName={coachName}
      activities={activities}
      todayISO={todayISO}
      onChanged={reload}
      onComment={addComment}
    />
  );

  // ---- Dziś ----
  const todays = data.sessions.filter((s) => s.session_date === todayISO);
  const todaysTraining = todays.filter((s) => s.workout_type !== "rest");
  const upcoming = data.sessions.find((s) => s.session_date > todayISO && s.workout_type !== "rest");
  const overdue = data.sessions
    .filter((s) => s.session_date < todayISO && s.session_date >= toISO(addDays(new Date(), -7)) && s.workout_type !== "rest" && !data.logs[s.id])
    .reverse();
  const activeCycle = cycleAt(cycles, todayISO);

  // ---- Kalendarz ----
  const weekDays = DAY_NAMES.map((name, i) => ({ name, iso: toISO(addDays(monday, i)), date: addDays(monday, i) }));

  // ---- Ja ----
  const weekStats = useMemo(() => {
    const buckets: { label: string; planned: number; done: number; load: number }[] = [];
    for (let w = -5; w <= 0; w++) {
      const start = toISO(addDays(startOfWeek(new Date()), w * 7));
      const end = toISO(addDays(startOfWeek(new Date()), w * 7 + 6));
      const list = data.sessions.filter((s) => s.session_date >= start && s.session_date <= end);
      buckets.push({
        label: start.slice(8) + "." + start.slice(5, 7),
        planned: list.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_distance_km ?? 0), 0),
        done: list.reduce((n, s) => {
          const l = data.logs[s.id];
          return n + (l && l.status !== "skipped" ? l.actual_distance_km ?? 0 : 0);
        }, 0),
        load: list.reduce((n, s) => n + sessionLoad(data.logs[s.id]), 0),
      });
    }
    return buckets;
  }, [data]);
  const maxKm = Math.max(1, ...weekStats.map((b) => Math.max(b.planned, b.done)));
  const thisWeek = weekStats[weekStats.length - 1];

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "today", label: "Dziś", icon: <><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></> },
    { key: "calendar", label: "Kalendarz", icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></> },
    { key: "me", label: "Ja", icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></> },
  ];

  return (
    <div className="min-h-screen flex flex-col max-w-xl mx-auto">
      <div className="flex-1 px-4 pt-5 pb-28 space-y-4">
        {!loaded && <p className="text-muted">Ładowanie...</p>}

        {loaded && tab === "today" && (
          <>
            <header>
              <div className="text-sm text-muted">{prettyDate(todayISO)}</div>
              <h1 className="text-3xl font-bold tracking-tight">Cześć, {profile.first_name}</h1>
              {activeCycle && (
                <span className="inline-block mt-2 text-xs font-semibold px-2.5 py-1 rounded-full"
                  style={{ background: CYCLE_COLORS[activeCycle.cycle.color].bg, color: CYCLE_COLORS[activeCycle.cycle.color].fg }}>
                  {activeCycle.cycle.name} · tydzień {activeCycle.week}/{activeCycle.weeks}
                </span>
              )}
            </header>

            {data.sessions.length === 0 && (
              <div className="bg-white border border-line rounded-2xl p-5 text-muted">
                Trener nie dodał jeszcze żadnego treningu. Gdy to zrobi, zobaczysz go tutaj.
              </div>
            )}

            {todaysTraining.map(card)}

            {data.sessions.length > 0 && todaysTraining.length === 0 && (
              <div className="bg-white border border-line rounded-2xl p-5">
                <div className="font-bold text-lg">
                  {todays.some((s) => s.workout_type === "rest") ? "Dziś odpoczynek" : "Dziś bez treningu"}
                </div>
                {upcoming && (
                  <p className="text-muted mt-1">
                    Następny: {upcoming.title}, {prettyDate(upcoming.session_date)}.
                  </p>
                )}
              </div>
            )}

            {overdue.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-bold">Do uzupełnienia</h2>
                {overdue.map((s) => {
                  const open = openId === s.id;
                  return open ? card(s) : (
                    <button key={s.id} onClick={() => setOpenId(s.id)}
                      className="w-full text-left bg-white border border-line rounded-xl px-4 py-3 flex justify-between items-center">
                      <span><span className="font-semibold">{s.title}</span>
                        <span className="block text-xs text-muted">{prettyDate(s.session_date)}</span></span>
                      <span className="text-sm font-semibold text-brand-600">Wpisz wynik</span>
                    </button>
                  );
                })}
              </section>
            )}
          </>
        )}

        {loaded && tab === "calendar" && (
          <>
            <header className="flex items-center justify-between">
              <h1 className="text-2xl font-bold tracking-tight">Kalendarz</h1>
              <div className="flex items-center gap-1">
                <button className={btnGhost} aria-label="Poprzedni tydzień" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
                <button className={btnGhost} aria-label="Następny tydzień" onClick={() => setMonday(addDays(monday, 7))}>›</button>
              </div>
            </header>
            <div className="text-sm text-muted -mt-2">{weekLabel(monday)}</div>
            {weekDays.map((d) => {
              const list = data.sessions.filter((s) => s.session_date === d.iso);
              const isToday = d.iso === todayISO;
              return (
                <div key={d.iso} className="space-y-2">
                  <div className="flex items-baseline gap-2">
                    <span className={`font-bold ${isToday ? "text-brand-600" : ""}`}>{d.name} {d.date.getDate()}</span>
                    {isToday && <span className="text-xs font-semibold text-brand-600">dziś</span>}
                  </div>
                  {list.length === 0 && <div className="text-sm text-muted pl-1">Wolne</div>}
                  {list.map((s) => {
                    const open = openId === s.id;
                    if (open) return card(s);
                    const st = execState(s, data.logs[s.id], todayISO);
                    const ex = EXEC_STYLE[st];
                    const ti = typeInfo(s.workout_type);
                    return (
                      <button key={s.id} onClick={() => setOpenId(s.id)}
                        className="w-full text-left bg-white border border-line rounded-xl px-4 py-3 flex items-center justify-between gap-2"
                        style={{ boxShadow: `inset 4px 0 0 ${ti.color}` }}>
                        <span className="min-w-0">
                          <span className="text-xs font-semibold block" style={{ color: ti.color }}>{ti.label}</span>
                          <span className="font-semibold block truncate">{s.title}</span>
                          <span className="text-xs text-muted">
                            {[s.planned_distance_km ? fmtKm(s.planned_distance_km) : null,
                              s.planned_duration_minutes ? `${s.planned_duration_minutes} min` : null].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-1 rounded-full shrink-0"
                          style={{ background: ex.bg, color: ex.fg, border: st === "planned" ? "1px solid #D5D3CA" : "none" }}>
                          {ex.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </>
        )}

        {loaded && tab === "me" && (
          <>
            <header>
              <h1 className="text-2xl font-bold tracking-tight">Ja</h1>
              <p className="text-muted text-sm">{profile.first_name} · zawodnik · trener: {coachName}</p>
            </header>

            <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
              <div className="font-bold">Ten tydzień</div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div><div className="text-muted text-xs">Plan</div><div className="font-bold">{fmtKm(thisWeek.planned)}</div></div>
                <div><div className="text-muted text-xs">Zrobione</div><div className="font-bold">{fmtKm(thisWeek.done)}</div></div>
                <div><div className="text-muted text-xs">Obciążenie</div><div className="font-bold">{thisWeek.load || "–"}</div></div>
              </div>
              <div className="pt-2">
                <div className="text-xs text-muted mb-2">Kilometry, ostatnie 6 tygodni</div>
                <div className="flex items-end gap-2 h-28">
                  {weekStats.map((b, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                      <div className="w-full flex items-end gap-0.5 flex-1">
                        <div className="flex-1 rounded-t bg-[#CBE4DC]" style={{ height: `${(b.planned / maxKm) * 100}%` }} title="plan" />
                        <div className="flex-1 rounded-t bg-brand-600" style={{ height: `${(b.done / maxKm) * 100}%` }} title="wykonane" />
                      </div>
                      <div className="text-[10px] text-muted">{b.label}</div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-4 text-xs text-muted mt-2">
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-[#CBE4DC] inline-block" />plan</span>
                  <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-brand-600 inline-block" />wykonane</span>
                </div>
              </div>
            </section>

            <StravaConnect athleteId={profile.id} />

            <button onClick={onLogout} className={`${btnGhost} w-full`}>Wyloguj się</button>
          </>
        )}
      </div>

      <nav aria-label="Menu" className="fixed bottom-0 inset-x-0 bg-white border-t border-line">
        <div className="max-w-xl mx-auto flex px-2 pt-2 pb-3">
          {tabs.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                tab === t.key ? "text-brand-600" : "text-muted"}`}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t.icon}</svg>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
