"use client";

import ActivityDetails from "@/components/ActivityDetails";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import StravaConnect from "@/components/StravaConnect";
import { btnGhost, btnPrimary, CommentThread, inputCls, TypeBadge } from "@/components/shared";
import { EndRelationButton, JoinCoach } from "@/components/Relation";
import AccountSection from "@/components/Account";
import { RpeHelp, WelcomeCard } from "@/components/Onboarding";
import ProgressView from "@/components/ProgressView";
import { AthleteProfileSection } from "@/components/AthleteProfile";
import { CoachProfileCard } from "@/components/CoachProfile";
import AthleteEvents from "@/components/AthleteEvents";
import NotificationBell, { Notif } from "@/components/Notifications";
import { loadCycles, loadPlanIds, loadRange, RangeData } from "@/lib/data";
import { matchSessions, StravaActivity, Suggestion } from "@/lib/match";
import {
  addDays, Comment, Cycle, CYCLE_COLORS, cycleAt, DAY_NAMES, EXEC_STYLE, execState,
  fmtKm, fmtPace, fmtTime, fromISO, prettyDate, Session, SessionLog, sessionLoad, startOfWeek, toISO,
  typeInfo, weekLabel,
} from "@/lib/workout";

export type AthleteProfile = { id: string; first_name: string | null };

type Tab = "today" | "calendar" | "progress" | "me";

// ------------------------------------------------------------------
// Karta treningu z wpisem wyniku
// ------------------------------------------------------------------
function SessionCard({
  session, log, comments, meId, coachName, suggestion, todayISO, onChanged, onComment, onIgnore,
}: {
  session: Session;
  log: SessionLog | undefined;
  comments: Comment[];
  meId: string;
  coachName: string;
  suggestion: Suggestion | undefined;
  todayISO: string;
  onChanged: () => void;
  onComment: (c: Comment) => void;
  onIgnore: (sessionId: string) => void;
}) {
  const sug = !log ? suggestion : undefined;
  const t = typeInfo(session.workout_type);
  const [status, setStatus] = useState<"done" | "partial" | "skipped">(
    log?.status ?? sug?.draft.status ?? "done"
  );
  const [distance, setDistance] = useState(
    log?.actual_distance_km?.toString() ??
      sug?.draft.distanceKm?.toString() ??
      session.planned_distance_km?.toString() ?? ""
  );
  const [duration, setDuration] = useState(
    log?.actual_duration_minutes?.toString() ??
      sug?.draft.durationMin?.toString() ??
      session.planned_duration_minutes?.toString() ?? ""
  );
  const [rpe, setRpe] = useState<number | null>(log?.rpe ?? null);
  const [note, setNote] = useState(log?.comment ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const isRest = session.workout_type === "rest";
  const state = execState(session, log, todayISO);

  async function save() {
    setBusy(true);
    setMsg(null);
    const payload: Record<string, any> = {
      session_id: session.id,
      athlete_id: meId,
      status,
      actual_distance_km: status === "skipped" || !distance ? null : Number(distance.replace(",", ".")),
      actual_duration_minutes: status === "skipped" || !duration ? null : Number(duration),
      rpe,
      comment: note.trim() || null,
    };
    if (sug && status !== "skipped") {
      payload.source = "strava";
      payload.strava_activity_ids = sug.draft.activityIds;
      payload.avg_heartrate = sug.draft.avgHeartrate;
      payload.elevation_gain_m = sug.draft.elevationGain;
    }
    const res = log
      ? await supabase.from("session_logs").update(payload).eq("id", log.id)
      : await supabase.from("session_logs").insert(payload);
    setBusy(false);
    if (res.error) {
      setMsg("Nie udało się zapisać: " + res.error.message);
      return;
    }
    setMsg("Zapisane!");
    // Dociągamy w tle przebieg treningu (km-splity, tętno, wykres), żeby trener od razu go widział.
    if (sug && status !== "skipped") {
      try {
        const { data: sess } = await supabase.auth.getSession();
        await fetch("/api/strava/details", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess.session?.access_token}` },
          body: JSON.stringify({ activityIds: sug.draft.activityIds }),
        });
      } catch { /* trener zobaczy przebieg po ponownym otwarciu wpisu przez zawodnika */ }
    }
    onChanged();
  }

  return (
    <section className="bg-white border border-line rounded-2xl overflow-hidden" style={{ boxShadow: `inset 0 5px 0 ${t.color}` }}>
      <div className="p-4 pt-5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <TypeBadge type={session.workout_type} />
            {session.group_event_id && <span className="text-[11px] font-bold uppercase tracking-wide text-[#6A3F93] bg-[#EFE6F7] rounded px-1.5 py-0.5">Grupowy</span>}
          </div>
          <span className="text-xs text-muted">{prettyDate(session.session_date)}{session.start_time ? `, ${fmtTime(session.start_time)}` : ""}</span>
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
          {sug && (
            <div className="rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-700 space-y-1">
              <div className="font-semibold">
                Strava: dopasowano {sug.draft.names.length > 1 ? `${sug.draft.names.length} aktywności` : `„${sug.draft.names[0]}”`}
                {sug.confidence === "low" ? " (sprawdź, czy to ten trening)" : ""}
              </div>
              <div>Dane są już wpisane poniżej. Wybierz RPE i zatwierdź.</div>
              <button onClick={() => onIgnore(session.id)} className="underline font-semibold">
                To nie ten trening
              </button>
            </div>
          )}
          {log?.source === "strava" && log.strava_activity_ids?.length > 0 && (
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-sm font-bold">Przebieg treningu</summary>
              <div className="mt-3">
                <ActivityDetails athleteId={meId} activityIds={log.strava_activity_ids} isOwner />
              </div>
            </details>
          )}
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
              {fmtPace(Number(distance.replace(",", ".")), Number(duration)) && (
                <p className="text-sm text-muted">
                  Tempo: {fmtPace(Number(distance.replace(",", ".")), Number(duration))}
                  {sug?.draft.avgHeartrate ? ` · tętno śr. ${Math.round(sug.draft.avgHeartrate)}` : ""}
                </p>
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
            <RpeHelp value={rpe} />
          </div>

          <textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Notatka dla trenera (opcjonalnie)" />
          <button onClick={save} disabled={busy} className={`${btnPrimary} w-full min-h-[46px]`}>
            {log ? "Zaktualizuj wynik" : sug ? "Zatwierdź wynik" : "Zapisz wynik"}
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
  const [activities, setActivities] = useState<StravaActivity[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [coachName, setCoachName] = useState("Trener");
  const [coachId, setCoachId] = useState<string | null>(null);
  const [coachChecked, setCoachChecked] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [monday, setMonday] = useState(startOfWeek(new Date()));
  const [openId, setOpenId] = useState<string | null>(null);
  const [evTick, setEvTick] = useState(0);

  const reload = useCallback(async () => {
    const planMap = await loadPlanIds({ athleteId: profile.id });
    const d = await loadRange(Object.keys(planMap), toISO(addDays(new Date(), -56)), toISO(addDays(new Date(), 120)));
    setData(d);
    setLoaded(true);
  }, [profile.id]);

  const loadActivities = useCallback(async () => {
    const { data: a } = await supabase
      .from("strava_activities")
      .select("id, strava_activity_id, activity_date, distance_km, duration_minutes, activity_type, raw_data")
      .eq("athlete_id", profile.id)
      .order("activity_date", { ascending: false })
      .limit(60);
    setActivities((a ?? []) as StravaActivity[]);
  }, [profile.id]);

  // Synchronizacja ze Stravą przy otwarciu aplikacji (nie częściej niż co 10 minut).
  const autoSync = useCallback(async () => {
    try {
      const last = Number(localStorage.getItem(`firtel_sync_${profile.id}`) ?? 0);
      if (Date.now() - last < 10 * 60 * 1000) return;
      const { data: conn } = await supabase
        .from("strava_connections").select("athlete_id").eq("athlete_id", profile.id).maybeSingle();
      if (!conn) return;
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) return;
      setSyncing(true);
      const res = await fetch("/api/strava/sync", {
        method: "POST",
        headers: { Authorization: `Bearer ${sess.session.access_token}` },
      });
      if (res.ok) localStorage.setItem(`firtel_sync_${profile.id}`, String(Date.now()));
      await loadActivities();
    } catch {
      /* synchronizacja jest dodatkiem, błąd nie blokuje aplikacji */
    } finally {
      setSyncing(false);
    }
  }, [profile.id, loadActivities]);

  const loadCoach = useCallback(async () => {
    const { data: l } = await supabase
      .from("coach_athlete_links")
      .select("coach_id, profiles!coach_athlete_links_coach_id_fkey(first_name)")
      .eq("athlete_id", profile.id)
      .eq("status", "active")
      .maybeSingle();
    setCoachId((l as any)?.coach_id ?? null);
    setCoachName((l as any)?.profiles?.first_name ?? "Trener");
    setCoachChecked(true);
  }, [profile.id]);

  useEffect(() => {
    reload();
    loadCycles({ athleteId: profile.id }).then(setCycles);
    loadActivities().then(() => autoSync());
    try {
      setIgnored(JSON.parse(localStorage.getItem(`firtel_ign_${profile.id}`) ?? "[]"));
    } catch { /* ignore */ }
    loadCoach();
  }, [profile.id, reload, loadActivities, autoSync, loadCoach]);

  // Uzupełnienie przebiegu dla wcześniej zatwierdzonych wpisów ze Stravy (max 5 aktywności naraz).
  useEffect(() => {
    const ids = Array.from(
      new Set(Object.values(data.logs).filter((l) => l.source === "strava").flatMap((l) => l.strava_activity_ids ?? []))
    );
    if (ids.length === 0) return;
    (async () => {
      const { data: have } = await supabase
        .from("strava_activity_details").select("strava_activity_id").eq("athlete_id", profile.id).in("strava_activity_id", ids);
      const got = new Set((have ?? []).map((r: any) => r.strava_activity_id));
      const missing = ids.filter((i) => !got.has(i)).slice(0, 5);
      if (missing.length === 0) return;
      const { data: sess } = await supabase.auth.getSession();
      await fetch("/api/strava/details", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sess.session?.access_token}` },
        body: JSON.stringify({ activityIds: missing }),
      }).catch(() => {});
    })();
  }, [data.logs, profile.id]);

  function openNotification(n: Notif) {
    if (n.type === "relation_ended") {
      setTab("me");
      return;
    }
    if (n.type === "group_invite") {
      reload();
      setTab("today");
      return;
    }
    reload();
    setTab("calendar");
    if (n.link_date) setMonday(startOfWeek(fromISO(n.link_date)));
    setOpenId(n.session_id);
  }

  function ignoreSuggestion(sessionId: string) {
    const next = Array.from(new Set([...ignored, sessionId]));
    setIgnored(next);
    try { localStorage.setItem(`firtel_ign_${profile.id}`, JSON.stringify(next)); } catch { /* ignore */ }
  }

  const { suggestions, extras } = useMemo(
    () => matchSessions(data.sessions, data.logs, activities, todayISO, toISO(addDays(new Date(), -14))),
    [data, activities, todayISO]
  );
  const sugBySession = useMemo(() => {
    const m: Record<string, Suggestion> = {};
    for (const x of suggestions) if (!ignored.includes(x.session.id)) m[x.session.id] = x;
    return m;
  }, [suggestions, ignored]);

  const afterSave = useCallback(async () => {
    await reload();
  }, [reload]);

  function addComment(c: Comment) {
    setData((p) => ({ ...p, comments: { ...p.comments, [c.session_id]: [...(p.comments[c.session_id] ?? []), c] } }));
  }

  const card = (s: Session) => (
    <SessionCard
      key={s.id + (sugBySession[s.id] ? ":s" : "")}
      session={s}
      log={data.logs[s.id]}
      comments={data.comments[s.id] ?? []}
      meId={profile.id}
      coachName={coachName}
      suggestion={sugBySession[s.id]}
      todayISO={todayISO}
      onChanged={afterSave}
      onComment={addComment}
      onIgnore={ignoreSuggestion}
    />
  );

  // ---- Dziś ----
  const todays = data.sessions.filter((s) => s.session_date === todayISO);
  const todaysTraining = todays.filter((s) => s.workout_type !== "rest");
  const upcoming = data.sessions.find((s) => s.session_date > todayISO && s.workout_type !== "rest");
  const pastUnlogged = data.sessions
    .filter((s) => s.session_date < todayISO && s.session_date >= toISO(addDays(new Date(), -14)) && s.workout_type !== "rest" && !data.logs[s.id])
    .reverse();
  const pendingStrava = pastUnlogged.filter((s) => sugBySession[s.id]);
  const overdue = pastUnlogged.filter((s) => !sugBySession[s.id] && s.session_date >= toISO(addDays(new Date(), -7)));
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
    { key: "progress", label: "Postępy", icon: <><path d="M3 20h18" /><path d="M6 16v-4M11 16V8M16 16v-6M21 16V5" /></> },
    { key: "me", label: "Ja", icon: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1-5 4-7 8-7s7 2 8 7" /></> },
  ];

  return (
    <div className="min-h-screen flex flex-col max-w-xl mx-auto">
      <div className="flex-1 px-4 pt-5 pb-28 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-lg font-bold text-brand-600">Firtel</span>
          <NotificationBell userId={profile.id} role="athlete" onOpen={openNotification} onNew={() => { reload(); setEvTick((t) => t + 1); }} />
        </div>
        {!loaded && <p className="text-muted">Ładowanie...</p>}
        {loaded && coachChecked && !coachId && tab !== "me" && (
          <div className="bg-[#FBEBCF] text-[#8A4F05] rounded-xl px-4 py-3 text-sm">
            Nie masz teraz trenera, więc nowe treningi się nie pojawią.{" "}
            <button className="font-semibold underline" onClick={() => setTab("me")}>Dołącz do trenera</button>
          </div>
        )}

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
            <AthleteEvents meId={profile.id} enabled={!!coachId} refreshTick={evTick} onChanged={reload} />

            <WelcomeCard role="athlete" userId={profile.id} />

            {data.sessions.length === 0 && coachId && (
              <div className="bg-white border border-line rounded-2xl p-5 text-muted">
                {coachName} nie dodał jeszcze żadnego treningu. Gdy to zrobi, zobaczysz go tutaj. Możesz w tym czasie połączyć Stravę w zakładce „Ja”.
              </div>
            )}

            {syncing && <p className="text-xs text-muted">Synchronizuję ze Stravą...</p>}

            {todaysTraining.map(card)}

            {pendingStrava.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-bold">Strava czeka na potwierdzenie ({pendingStrava.length})</h2>
                {pendingStrava.map(card)}
              </section>
            )}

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
            <AthleteEvents meId={profile.id} enabled={!!coachId} refreshTick={evTick} onChanged={reload} />
            {weekDays.map((d) => {
              const list = data.sessions.filter((s) => s.session_date === d.iso);
              const isToday = d.iso === todayISO;
              return (
                <div key={d.iso} className="space-y-2">
                  <div className="flex items-baseline gap-2">
                    <span className={`font-bold ${isToday ? "text-brand-600" : ""}`}>{d.name} {d.date.getDate()}</span>
                    {isToday && <span className="text-xs font-semibold text-brand-600">dziś</span>}
                  </div>
                  {list.length === 0 && extras.filter((a) => a.activity_date === d.iso).length === 0 && (
                    <div className="text-sm text-muted pl-1">Wolne</div>
                  )}
                  {extras.filter((a) => a.activity_date === d.iso).map((a) => (
                    <div key={a.id} className="bg-[#ECEBE5] rounded-xl px-4 py-2.5 text-sm text-[#3A4540]">
                      <span className="font-semibold">Dodatkowy bieg ze Stravy</span>
                      <span className="block text-xs">
                        {a.distance_km ? fmtKm(Number(a.distance_km)) : ""}
                        {a.duration_minutes ? ` · ${a.duration_minutes} min` : ""}
                        {fmtPace(Number(a.distance_km), a.duration_minutes) ? ` · ${fmtPace(Number(a.distance_km), a.duration_minutes)}` : ""}
                      </span>
                    </div>
                  ))}
                  {list.map((s) => {
                    const open = openId === s.id;
                    if (open) return card(s);
                    const st = execState(s, data.logs[s.id], todayISO);
                    const pendingSug = !data.logs[s.id] && sugBySession[s.id] && s.session_date <= todayISO;
                    const ex = pendingSug
                      ? { bg: "#E1EFEA", fg: "#0B5A4C", dot: "#0E6B5B", label: "Do potwierdzenia" }
                      : EXEC_STYLE[st];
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

        {loaded && tab === "progress" && (
          <ProgressView role="athlete" athleteId={profile.id} athleteName={profile.first_name ?? "Ja"} />
        )}

        {loaded && tab === "me" && (
          <>
            <header>
              <h1 className="text-2xl font-bold tracking-tight">Ja</h1>
              <p className="text-muted text-sm">{profile.first_name} · zawodnik · {coachId ? `trener: ${coachName}` : "bez trenera"}</p>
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

            <AthleteProfileSection athleteId={profile.id} />

            <StravaConnect athleteId={profile.id} />

            {coachChecked && (
              <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
                <div className="font-bold">Trener</div>
                {coachId ? (
                  <>
                    <p className="text-sm text-muted">Twój trener: {coachName}</p>
                    <CoachProfileCard coachId={coachId} coachName={coachName} />
                    <EndRelationButton
                      coachId={coachId}
                      athleteId={profile.id}
                      label="Zakończ współpracę z trenerem"
                      title="Zakończyć współpracę?"
                      text="Trener przestanie widzieć Twój plan i treningi. Twoja historia zostaje u Ciebie, a później możesz dołączyć do trenera kodem zaproszenia."
                      onEnded={() => { setCoachId(null); }}
                    />
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted">Nie masz teraz trenera. Wpisz kod zaproszenia, żeby dołączyć.</p>
                    <JoinCoach athleteId={profile.id} onJoined={() => { loadCoach(); reload(); }} />
                  </>
                )}
              </section>
            )}

            <AccountSection />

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
