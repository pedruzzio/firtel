"use client";

import ActivityDetails from "@/components/ActivityDetails";
import { EndRelationButton } from "@/components/Relation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { AthleteLite } from "@/components/CoachApp";
import {
  Avatar, btnGhost, btnPrimary, CommentThread, inputCls, Label, Modal,
} from "@/components/shared";
import { ensurePlanId, loadCycles, loadRange, loadTemplates, RangeData } from "@/lib/data";
import { LoadPanel, LoadSettingsModal, WeekToolsModal } from "@/components/WeekTools";
import PlanWizard from "@/components/PlanWizard";
import StepsBuilder from "@/components/StepsBuilder";
import { DEFAULT_SETTINGS, mergeSettings, PlanSettings, summarizeWeek } from "@/lib/planning";
import {
  addDays, Comment, Cycle, CycleColor, CYCLE_COLORS, cycleAt, DAY_NAMES, EXEC_STYLE,
  execState, fmtDate, fmtTime, fmtDuration, fmtKm, fmtPace, fromISO, rpeLabel, Session, sessionLoad, startOfWeek, Template,
  toISO, typeInfo, WORKOUT_TYPES, WorkoutType, weekLabel, prettyDate,
} from "@/lib/workout";

type SessionDraft = {
  id?: string;
  date: string;
  type: WorkoutType;
  title: string;
  description: string;
  distance: string;
  duration: string;
};

const emptyDraft = (date: string): SessionDraft => ({
  date, type: "easy", title: "", description: "", distance: "", duration: "",
});

type CycleDraft = { id?: string; name: string; color: CycleColor; start: string; end: string };

export default function CoachCalendar({
  coachId, athletes, athleteId, onSelectAthlete, onInvite, onProgress, onEnded, focus, onFocusDone, refreshTick,
}: {
  coachId: string;
  athletes: AthleteLite[];
  athleteId: string | null;
  onSelectAthlete: (id: string) => void;
  onInvite: () => void;
  onProgress?: () => void;
  onEnded: (athleteId: string) => void;
  focus?: { sessionId: string | null; date: string | null; nonce: number } | null;
  onFocusDone?: () => void;
  refreshTick?: number;
}) {
  const todayISO = toISO(new Date());
  const [monday, setMonday] = useState(startOfWeek(new Date()));
  const [planId, setPlanId] = useState<string | null>(null);
  const [data, setData] = useState<RangeData>({ sessions: [], logs: {}, comments: {} });
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [tab, setTab] = useState<"mine" | "system">("mine");
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [cycleDraft, setCycleDraft] = useState<CycleDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unpublished, setUnpublished] = useState<{ id: string; session_date: string }[]>([]);
  const [settings, setSettings] = useState<PlanSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showWeekTools, setShowWeekTools] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const athlete = athletes.find((a) => a.id === athleteId) ?? null;
  const rangeFrom = toISO(addDays(monday, -28));
  const rangeTo = toISO(addDays(monday, 6));

  const reload = useCallback(async () => {
    if (!athleteId) return;
    const pid = await ensurePlanId(coachId, athleteId);
    setPlanId(pid);
    // wszystkie plany tego zawodnika u tego trenera
    const { data: plans } = await supabase
      .from("training_plans").select("id").eq("coach_id", coachId).eq("athlete_id", athleteId);
    const ids = (plans ?? []).map((p) => p.id);
    setData(await loadRange(ids, rangeFrom, rangeTo));
    if (ids.length > 0) {
      const { data: dr } = await supabase
        .from("training_sessions").select("id, session_date").in("plan_id", ids).eq("published", false);
      setUnpublished((dr ?? []) as { id: string; session_date: string }[]);
    } else {
      setUnpublished([]);
    }
  }, [coachId, athleteId, rangeFrom, rangeTo]);

  useEffect(() => {
    supabase.from("coach_settings").select("settings").eq("coach_id", coachId).maybeSingle()
      .then(({ data: row }) => setSettings(mergeSettings((row as any)?.settings)));
  }, [coachId]);

  async function saveSettings(next: PlanSettings) {
    setSettings(next);
    await supabase.from("coach_settings").upsert({ coach_id: coachId, settings: next }, { onConflict: "coach_id" });
  }

  async function publish(ids: string[], what: string) {
    if (ids.length === 0) return;
    if (!window.confirm(`Opublikować ${what} (${ids.length})? ${athlete?.first_name ?? "Zawodnik"} zobaczy je od razu i dostanie jedno powiadomienie o zmianach w planie.`)) return;
    setBusy(true);
    setError(null);
    for (let i = 0; i < ids.length; i += 40) {
      const { error: e } = await supabase.from("training_sessions").update({ published: true }).in("id", ids.slice(i, i + 40));
      if (e) { setError("Nie udało się opublikować: " + e.message); break; }
    }
    setBusy(false);
    setNotice(`Opublikowano ${ids.length}. ${athlete?.first_name ?? "Zawodnik"} widzi już te treningi.`);
    setDraft(null);
    await reload();
  }

  async function unpublishSession(id: string) {
    setBusy(true);
    const { error: e } = await supabase.from("training_sessions").update({ published: false }).eq("id", id);
    setBusy(false);
    if (e) { setError("Nie udało się cofnąć publikacji: " + e.message); return; }
    setNotice("Trening wrócił do szkiców. Zawodnik już go nie widzi.");
    setDraft(null);
    await reload();
  }

  useEffect(() => { if (!draft) setShowSteps(false); }, [draft]);

  useEffect(() => { reload(); }, [reload]);

  // Odświeżenie, gdy dzwonek wykryje nowe powiadomienie.
  useEffect(() => { if (refreshTick) reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [refreshTick]);

  // Przejście z powiadomienia: właściwy tydzień i otwarcie treningu, gdy tylko się załaduje.
  const [pendingOpen, setPendingOpen] = useState<{ id: string; until: number } | null>(null);
  useEffect(() => {
    if (!focus) return;
    if (focus.date) setMonday(startOfWeek(fromISO(focus.date)));
    if (focus.sessionId) setPendingOpen({ id: focus.sessionId, until: Date.now() + 8000 });
    onFocusDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  useEffect(() => {
    if (!pendingOpen) return;
    if (Date.now() > pendingOpen.until) { setPendingOpen(null); return; }
    const s = data.sessions.find((x) => x.id === pendingOpen.id);
    if (s) { openSession(s); setPendingOpen(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOpen, data.sessions]);

  useEffect(() => {
    if (!athleteId) return;
    loadCycles({ coachId }).then((all) => setCycles(all.filter((c) => c.athlete_id === athleteId)));
  }, [coachId, athleteId]);

  useEffect(() => { loadTemplates().then(setTemplates); }, []);

  const days = useMemo(
    () => DAY_NAMES.map((name, i) => ({ name, date: addDays(monday, i), iso: toISO(addDays(monday, i)) })),
    [monday]
  );

  const weekSessions = data.sessions.filter((s) => s.session_date >= toISO(monday) && s.session_date <= toISO(addDays(monday, 6)));
  const plannedKm = weekSessions.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_distance_km ?? 0), 0);
  const plannedMin = weekSessions.reduce((n, s) => n + (s.workout_type === "rest" ? 0 : s.planned_duration_minutes ?? 0), 0);
  const doneKm = weekSessions.reduce((n, s) => {
    const l = data.logs[s.id];
    return n + (l && l.status !== "skipped" ? l.actual_distance_km ?? 0 : 0);
  }, 0);

  function loadForWeek(offset: number) {
    const start = toISO(addDays(monday, offset * 7));
    const end = toISO(addDays(monday, offset * 7 + 6));
    return data.sessions
      .filter((s) => s.session_date >= start && s.session_date <= end)
      .reduce((n, s) => n + sessionLoad(data.logs[s.id]), 0);
  }
  const thisLoad = loadForWeek(0);
  const prev = [-4, -3, -2, -1].map(loadForWeek).filter((x) => x > 0);
  const avgLoad = prev.length ? Math.round(prev.reduce((a, b) => a + b, 0) / prev.length) : null;

  // ---------- akcje ----------

  async function createFromTemplate(t: Template, iso: string) {
    if (!planId) return;
    setError(null);
    const { error: e } = await supabase.from("training_sessions").insert({
      plan_id: planId, session_date: iso, title: t.name, description: t.description,
      planned_distance_km: t.distance_km, planned_duration_minutes: t.duration_minutes,
      workout_type: t.workout_type, published: false,
    });
    if (e) setError("Nie udało się dodać treningu: " + e.message);
    await reload();
  }

  async function moveSession(id: string, iso: string) {
    setError(null);
    const { error: e } = await supabase.from("training_sessions").update({ session_date: iso }).eq("id", id);
    if (e) setError("Nie udało się przenieść treningu: " + e.message);
    await reload();
  }

  async function saveSession() {
    if (!draft || !planId || !draft.title.trim()) return;
    setBusy(true);
    setError(null);
    const payload = {
      session_date: draft.date,
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      planned_distance_km: draft.distance ? Number(draft.distance.replace(",", ".")) : null,
      planned_duration_minutes: draft.duration ? Number(draft.duration) : null,
      workout_type: draft.type,
    };
    const res = draft.id
      ? await supabase.from("training_sessions").update(payload).eq("id", draft.id)
      : await supabase.from("training_sessions").insert({ ...payload, plan_id: planId, published: false });
    setBusy(false);
    if (res.error) { setError("Nie udało się zapisać: " + res.error.message); return; }
    setDraft(null);
    await reload();
  }

  async function deleteSession() {
    if (!draft?.id) return;
    if (!window.confirm("Usunąć ten trening razem z wynikiem i komentarzami?")) return;
    setBusy(true);
    const { error: e } = await supabase.from("training_sessions").delete().eq("id", draft.id);
    setBusy(false);
    if (e) { setError("Nie udało się usunąć: " + e.message); return; }
    setDraft(null);
    await reload();
  }

  async function saveAsTemplate() {
    if (!draft || !draft.title.trim()) return;
    const { error: e } = await supabase.from("workout_templates").insert({
      coach_id: coachId, is_system: false, name: draft.title.trim(),
      workout_type: draft.type, description: draft.description.trim() || null,
      distance_km: draft.distance ? Number(draft.distance.replace(",", ".")) : null,
      duration_minutes: draft.duration ? Number(draft.duration) : null,
    });
    if (e) { setError("Nie udało się zapisać szablonu: " + e.message); return; }
    setTemplates(await loadTemplates());
    setTab("mine");
  }

  async function saveCycle() {
    if (!cycleDraft || !athleteId || !cycleDraft.name.trim() || !cycleDraft.start || !cycleDraft.end) return;
    if (cycleDraft.end < cycleDraft.start) { setError("Koniec cyklu musi być po jego początku."); return; }
    setBusy(true);
    setError(null);
    const payload = {
      name: cycleDraft.name.trim(), color: cycleDraft.color,
      start_date: cycleDraft.start, end_date: cycleDraft.end,
    };
    const res = cycleDraft.id
      ? await supabase.from("training_cycles").update(payload).eq("id", cycleDraft.id)
      : await supabase.from("training_cycles").insert({ ...payload, coach_id: coachId, athlete_id: athleteId });
    setBusy(false);
    if (res.error) { setError("Nie udało się zapisać cyklu: " + res.error.message); return; }
    setCycleDraft(null);
    const all = await loadCycles({ coachId });
    setCycles(all.filter((c) => c.athlete_id === athleteId));
  }

  async function deleteCycle() {
    if (!cycleDraft?.id) return;
    await supabase.from("training_cycles").delete().eq("id", cycleDraft.id);
    setCycleDraft(null);
    const all = await loadCycles({ coachId });
    setCycles(all.filter((c) => c.athlete_id === athleteId));
  }

  function openSession(s: Session) {
    setDraft({
      id: s.id, date: s.session_date, type: s.workout_type, title: s.title,
      description: s.description ?? "", distance: s.planned_distance_km?.toString() ?? "",
      duration: s.planned_duration_minutes?.toString() ?? "",
    });
  }

  function onDropDay(e: React.DragEvent, iso: string) {
    e.preventDefault();
    try {
      const p = JSON.parse(e.dataTransfer.getData("text/plain"));
      if (p.kind === "template") {
        const t = templates.find((x) => x.id === p.id);
        if (t) createFromTemplate(t, iso);
      } else if (p.kind === "session") {
        moveSession(p.id, iso);
      }
    } catch { /* ignore */ }
  }

  // ---------- widok ----------

  if (athletes.length === 0) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-bold">Kalendarz</h1>
        <div className="bg-white border border-line rounded-2xl p-6 mt-4">
          <p className="text-muted">Najpierw zaproś zawodnika, żeby zaplanować mu trening.</p>
          <button onClick={onInvite} className={`${btnPrimary} mt-4`}>Pokaż kod zaproszenia</button>
        </div>
      </div>
    );
  }

  const shownTemplates = templates.filter((t) => (tab === "system" ? t.is_system : !t.is_system));
  const current = cycleAt(cycles, todayISO);
  const draftSession = draft?.id ? data.sessions.find((s) => s.id === draft.id) : undefined;
  const draftLog = draftSession ? data.logs[draftSession.id] : undefined;
  const draftComments: Comment[] = draftSession ? data.comments[draftSession.id] ?? [] : [];

  return (
    <div className="space-y-4 max-w-[1400px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar first={athlete?.first_name} last={athlete?.last_name} size={44} />
          <div>
            <select
              value={athleteId ?? ""}
              onChange={(e) => onSelectAthlete(e.target.value)}
              className="text-xl md:text-2xl font-bold bg-transparent -ml-1 pr-2 focus:outline-none"
              aria-label="Zawodnik"
            >
              {athletes.map((a) => (
                <option key={a.id} value={a.id}>{a.first_name} {a.last_name}</option>
              ))}
            </select>
            <div className="text-sm text-muted">
              {current ? `Cykl: ${current.cycle.name}, tydzień ${current.week}/${current.weeks}` : "Brak aktywnego cyklu"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className={btnGhost} aria-label="Poprzedni tydzień" onClick={() => setMonday(addDays(monday, -7))}>‹</button>
          <span className="font-semibold text-sm min-w-[150px] text-center">{weekLabel(monday)}</span>
          <button className={btnGhost} aria-label="Następny tydzień" onClick={() => setMonday(addDays(monday, 7))}>›</button>
          <button className={btnGhost} onClick={() => setMonday(startOfWeek(new Date()))}>Dziś</button>
          <button className={btnGhost} disabled={!planId} onClick={() => setShowWeekTools(true)}>Tydzień ▾</button>
          <button className={btnGhost} disabled={!planId} onClick={() => setShowWizard(true)}>Kreator planu</button>
          {onProgress && <button className={btnGhost} onClick={onProgress}>Postępy</button>}
          {athlete && (
            <EndRelationButton
              coachId={coachId}
              athleteId={athlete.id}
              label="Zakończ współpracę"
              title={`Zakończyć współpracę z ${athlete.first_name ?? "zawodnikiem"}?`}
              text="Przestaniesz widzieć plan i treningi tego zawodnika. Zawodnik zachowa swoją historię i może dołączyć do innego trenera. Tej zmiany nie cofniesz z poziomu aplikacji (zawodnik musi ponownie wpisać Twój kod)."
              onEnded={() => onEnded(athlete.id)}
              className="text-xs text-muted hover:text-[#B3261E] px-2"
            />
          )}
        </div>
      </header>

      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
      {notice && (
        <div className="text-sm text-[#0B5A4C] bg-brand-50 border border-[#BFDDD3] rounded-lg px-3 py-2 flex items-start justify-between gap-3">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} aria-label="Zamknij komunikat" className="font-bold leading-none px-1">×</button>
        </div>
      )}
      {unpublished.length > 0 && (() => {
        const weekIds = unpublished.filter((d) => d.session_date >= toISO(monday) && d.session_date <= toISO(addDays(monday, 6))).map((d) => d.id);
        return (
          <div className="rounded-xl bg-[#FBEBCF] text-[#8A4F05] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm">
              <b>Szkice: {unpublished.length}</b>{weekIds.length > 0 ? ` (w tym tygodniu: ${weekIds.length})` : ""}.
              {" "}{athlete?.first_name ?? "Zawodnik"} ich nie widzi, dopóki ich nie opublikujesz.
            </span>
            <span className="flex gap-2">
              {weekIds.length > 0 && weekIds.length !== unpublished.length && (
                <button className={btnGhost} disabled={busy} onClick={() => publish(weekIds, "szkice z tego tygodnia")}>Opublikuj tydzień ({weekIds.length})</button>
              )}
              <button className={btnPrimary} disabled={busy} onClick={() => publish(unpublished.map((d) => d.id), "wszystkie szkice")}>
                Opublikuj {weekIds.length === unpublished.length ? "tydzień" : "wszystko"} ({unpublished.length})
              </button>
            </span>
          </div>
        );
      })()}

      {weekSessions.length === 0 && (
        <div className="bg-white border border-dashed border-[#BDBBB1] rounded-2xl px-5 py-4 text-sm text-muted">
          Ten tydzień jest jeszcze pusty. Kliknij „+ Dodaj” przy wybranym dniu, wpisz trening albo wybierz gotowy z biblioteki szablonów. Nowe treningi są szkicem: zawodnik zobaczy je dopiero po kliknięciu „Opublikuj”.
        </div>
      )}

      {/* Cykle */}
      <section aria-label="Cykle" className="bg-white border border-line rounded-2xl p-3 px-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-muted uppercase tracking-wide">Cykle treningowe</span>
          <button
            className="text-sm font-semibold text-brand-600"
            onClick={() => setCycleDraft({ name: "", color: "blue", start: toISO(monday), end: toISO(addDays(monday, 27)) })}
          >
            + Dodaj cykl
          </button>
        </div>
        {cycles.length === 0 ? (
          <p className="text-sm text-muted">Dodaj cykl (np. Baza, Specyficzny), żeby zobaczyć kolorowe bloki w planie.</p>
        ) : (
          <div className="flex gap-1 overflow-x-auto">
            {cycles.map((c) => {
              const col = CYCLE_COLORS[c.color];
              const days = Math.round((fromISO(c.end_date).getTime() - fromISO(c.start_date).getTime()) / 86400000) + 1;
              const active = c.start_date <= toISO(addDays(monday, 6)) && c.end_date >= toISO(monday);
              return (
                <button
                  key={c.id}
                  onClick={() => setCycleDraft({ id: c.id, name: c.name, color: c.color, start: c.start_date, end: c.end_date })}
                  className="rounded-lg px-3 py-2 text-left text-sm font-semibold shrink-0"
                  style={{
                    background: col.bg, color: col.fg, flexGrow: days, minWidth: 130,
                    outline: active ? `2px solid ${col.fg}` : "none",
                  }}
                >
                  {c.name}
                  <span className="block text-xs font-medium opacity-80">
                    {Math.ceil(days / 7)} tyg. · {fmtDate(c.start_date)}–{fmtDate(c.end_date)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-4 items-start">
        <section className="flex-[999_1_620px] min-w-0 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
            {days.map((d) => {
              const list = data.sessions.filter((s) => s.session_date === d.iso);
              const isToday = d.iso === todayISO;
              return (
                <div
                  key={d.iso}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDropDay(e, d.iso)}
                  className="rounded-xl p-2.5 flex flex-col gap-2 min-h-[120px] md:min-h-[260px] min-w-0"
                  style={{
                    background: isToday ? "#EEF6F3" : "#FBFAF7",
                    border: `1px solid ${isToday ? "#0E6B5B" : "#E4E2DA"}`,
                  }}
                >
                  <div className="flex justify-between items-baseline">
                    <span className="font-bold">{d.name}</span>
                    <span className="text-sm text-muted">{d.date.getDate()}</span>
                  </div>
                  {list.map((s) => {
                    const t = typeInfo(s.workout_type);
                    const log = data.logs[s.id];
                    const st = execState(s, log, todayISO);
                    const ex = EXEC_STYLE[st];
                    const nComments = (data.comments[s.id] ?? []).length;
                    return (
                      <div key={s.id} className="space-y-1.5">
                        <button
                          draggable
                          onDragStart={(e) => e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "session", id: s.id }))}
                          onClick={() => openSession(s)}
                          className={`w-full text-left rounded-lg px-2.5 py-2 min-w-0 border ${
                            s.published === false ? "bg-[#FFFCF2] border-dashed border-[#D9B25C]" : "bg-white border-line"
                          }`}
                          style={{ boxShadow: `inset 4px 0 0 ${t.color}` }}
                        >
                          <div className="text-xs font-semibold flex items-center justify-between gap-1" style={{ color: t.color }}>
                            <span>{t.label}</span>
                            {s.published === false && <span className="text-[10px] font-bold uppercase tracking-wide text-[#8A4F05] bg-[#FBEBCF] rounded px-1.5 py-0.5">Szkic</span>}
                            {s.group_event_id && <span className="text-[10px] font-bold uppercase tracking-wide text-[#6A3F93] bg-[#EFE6F7] rounded px-1.5 py-0.5">Grupowy{s.start_time ? ` ${fmtTime(s.start_time)}` : ""}</span>}
                          </div>
                          <div className="font-semibold text-[15px] leading-tight break-words">{s.title}</div>
                          <div className="text-xs text-muted mt-0.5">
                            {[s.planned_distance_km ? fmtKm(s.planned_distance_km) : null,
                              s.planned_duration_minutes ? `${s.planned_duration_minutes} min` : null]
                              .filter(Boolean).join(" · ")}
                            {nComments > 0 ? `  💬 ${nComments}` : ""}
                          </div>
                        </button>
                        {st !== "planned" && st !== "rest" && (
                          <div className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            style={{ background: ex.bg, color: ex.fg }}>
                            {ex.label}
                            {log && log.status !== "skipped" && (
                              <>
                                {log.actual_distance_km != null ? `: ${fmtKm(log.actual_distance_km)}` : ""}
                                {log.rpe ? ` · RPE ${log.rpe}` : ""}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <button
                    onClick={() => setDraft(emptyDraft(d.iso))}
                    className="mt-auto border border-dashed border-[#BDBBB1] rounded-lg py-2 text-center text-muted text-sm font-semibold hover:bg-white"
                  >
                    + Dodaj
                  </button>
                </div>
              );
            })}
          </div>

          <LoadPanel
            summary={summarizeWeek(data.sessions, data.logs, monday, settings)}
            settings={settings}
            onSettings={() => setShowSettings(true)}
          />
        </section>

        <aside className="flex-[1_1_220px] max-w-full bg-white border border-line rounded-2xl p-4 space-y-3">
          <div className="font-bold">Szablony</div>
          <div className="flex gap-1.5">
            {(["mine", "system"] as const).map((k) => (
              <button key={k} onClick={() => setTab(k)}
                className={`flex-1 py-1.5 rounded-lg text-sm font-semibold ${tab === k ? "bg-brand-50 text-brand-600" : "bg-paper text-muted"}`}>
                {k === "mine" ? "Moje" : "Firtel"}
              </button>
            ))}
          </div>
          {shownTemplates.length === 0 && (
            <p className="text-sm text-muted">
              {tab === "mine" ? "Nie masz jeszcze własnych szablonów. W oknie treningu użyj „Zapisz jako szablon”." : "Brak szablonów."}
            </p>
          )}
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {shownTemplates.map((t) => {
              const ti = typeInfo(t.workout_type);
              return (
                <div
                  key={t.id}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", JSON.stringify({ kind: "template", id: t.id }))}
                  className="border border-line rounded-lg px-3 py-2 bg-white cursor-grab"
                  style={{ boxShadow: `inset 4px 0 0 ${ti.color}` }}
                >
                  <div className="font-semibold text-sm">{t.name}</div>
                  <div className="text-xs text-muted">
                    {ti.label}{t.distance_km ? ` · ${fmtKm(t.distance_km)}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">Przeciągnij szablon na dzień. Treningi można też przenosić między dniami.</p>
        </aside>
      </div>

      {draft && (
        <Modal title={draft.id ? "Trening" : "Nowy trening"} onClose={() => setDraft(null)}>
          <div className="space-y-3">
            {!draft.id && templates.length > 0 && (
              <div>
                <Label>Wstaw z szablonu</Label>
                <select
                  className={inputCls}
                  defaultValue=""
                  onChange={(e) => {
                    const t = templates.find((x) => x.id === e.target.value);
                    if (t) setDraft({
                      ...draft, type: t.workout_type, title: t.name, description: t.description ?? "",
                      distance: t.distance_km?.toString() ?? "", duration: t.duration_minutes?.toString() ?? "",
                    });
                  }}
                >
                  <option value="">Wybierz szablon...</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.is_system ? "Firtel: " : ""}{t.name}</option>)}
                </select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data</Label>
                <input type="date" className={inputCls} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
              </div>
              <div>
                <Label>Rodzaj</Label>
                <select className={inputCls} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as WorkoutType })}>
                  {WORKOUT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>
            <div>
              <Label>Tytuł</Label>
              <input className={inputCls} value={draft.title} placeholder="np. Interwały 6 × 800 m"
                onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </div>
            <div>
              <Label>Opis dla zawodnika</Label>
              <textarea className={inputCls} rows={3} value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              {!showSteps && (
                <button type="button" className="mt-1.5 text-sm font-semibold text-brand-600" onClick={() => setShowSteps(true)}>
                  Zbuduj trening z kroków
                </button>
              )}
            </div>
            {showSteps && (
              <StepsBuilder
                defaultPace={settings.pace}
                onClose={() => setShowSteps(false)}
                onApply={(r) => {
                  setDraft({ ...draft, description: r.text, distance: String(r.km), duration: String(r.min) });
                  setShowSteps(false);
                }}
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Dystans (km)</Label>
                <input className={inputCls} inputMode="decimal" value={draft.distance}
                  onChange={(e) => setDraft({ ...draft, distance: e.target.value })} />
              </div>
              <div>
                <Label>Czas (min)</Label>
                <input className={inputCls} inputMode="numeric" value={draft.duration}
                  onChange={(e) => setDraft({ ...draft, duration: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button className={btnPrimary} disabled={busy || !draft.title.trim()} onClick={saveSession}>Zapisz</button>
              <button className={btnGhost} disabled={!draft.title.trim()} onClick={saveAsTemplate}>Zapisz jako szablon</button>
              {draft.id && <button className="px-4 py-2.5 text-sm rounded-lg text-red-700 font-semibold" onClick={deleteSession}>Usuń</button>}
            </div>
            {draftSession && draftSession.published === false && (
              <div className="rounded-lg bg-[#FBEBCF] text-[#8A4F05] text-sm px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                <span>To jest szkic. Zawodnik go nie widzi.</span>
                <button className={btnPrimary} disabled={busy} onClick={() => publish([draftSession.id], "ten trening")}>Opublikuj</button>
              </div>
            )}
            {draftSession && draftSession.published !== false && !draftLog && (
              <button className="text-sm font-semibold text-muted underline" disabled={busy} onClick={() => unpublishSession(draftSession.id)}>
                Cofnij do szkiców (zawodnik przestanie go widzieć)
              </button>
            )}

            {draftSession && (
              <div className="border-t border-line pt-3 space-y-3">
                <div className="text-sm font-bold">Wykonanie · {prettyDate(draftSession.session_date)}</div>
                {draftLog ? (
                  <div className="rounded-lg px-3 py-2 text-sm" style={{ background: EXEC_STYLE[execState(draftSession, draftLog, todayISO)].bg }}>
                    <b>{EXEC_STYLE[execState(draftSession, draftLog, todayISO)].label}</b>
                    {draftLog.status !== "skipped" && (
                      <>
                        {draftLog.actual_distance_km != null ? ` · ${fmtKm(draftLog.actual_distance_km)}` : ""}
                        {draftLog.actual_duration_minutes ? ` · ${draftLog.actual_duration_minutes} min` : ""}
                        {fmtPace(draftLog.actual_distance_km, draftLog.actual_duration_minutes)
                          ? ` · ${fmtPace(draftLog.actual_distance_km, draftLog.actual_duration_minutes)}`
                          : ""}
                        {draftLog.avg_heartrate ? ` · tętno ${Math.round(draftLog.avg_heartrate)}` : ""}
                        {draftLog.rpe ? ` · RPE ${draftLog.rpe}/10 (${rpeLabel(draftLog.rpe)})` : ""}
                        {draftLog.source === "strava" ? " · ze Stravy" : ""}
                      </>
                    )}
                    {draftLog.comment && <div className="mt-1 text-[#3A4540]">„{draftLog.comment}”</div>}
                  </div>
                ) : (
                  <p className="text-sm text-muted">Zawodnik jeszcze nie wpisał wyniku.</p>
                )}
                {draftLog?.source === "strava" && draftLog.strava_activity_ids?.length > 0 && athleteId && (
                  <details className="rounded-xl border border-line p-3">
                    <summary className="cursor-pointer text-sm font-bold">Przebieg treningu (Strava)</summary>
                    <div className="mt-3">
                      <ActivityDetails athleteId={athleteId} activityIds={draftLog.strava_activity_ids} isOwner={false} />
                    </div>
                  </details>
                )}
                <div className="text-sm font-bold">Komentarze</div>
                <CommentThread
                  sessionId={draftSession.id}
                  comments={draftComments}
                  meId={coachId}
                  otherName={athlete?.first_name ?? "Zawodnik"}
                  onPosted={(c) =>
                    setData((p) => ({ ...p, comments: { ...p.comments, [c.session_id]: [...(p.comments[c.session_id] ?? []), c] } }))
                  }
                />
              </div>
            )}
          </div>
        </Modal>
      )}

      {showSettings && <LoadSettingsModal settings={settings} onSave={saveSettings} onClose={() => setShowSettings(false)} />}
      {showWeekTools && planId && (
        <WeekToolsModal
          coachId={coachId}
          planId={planId}
          monday={monday}
          sessions={data.sessions}
          onClose={() => setShowWeekTools(false)}
          onDone={async (msg) => { setNotice(msg); await reload(); }}
        />
      )}

      {showWizard && planId && athlete && (
        <PlanWizard
          coachId={coachId}
          athlete={{ id: athlete.id, first_name: athlete.first_name }}
          planId={planId}
          templates={templates}
          settings={settings}
          baselineKm={summarizeWeek(data.sessions, data.logs, monday, settings).baselineKm}
          baselineLoad={summarizeWeek(data.sessions, data.logs, monday, settings).baselineLoad}
          initialMonday={monday}
          onClose={() => setShowWizard(false)}
          onDone={async (msg, first) => { setNotice(msg); setMonday(first); await reload(); }}
        />
      )}

      {cycleDraft && (
        <Modal title={cycleDraft.id ? "Cykl" : "Nowy cykl"} onClose={() => setCycleDraft(null)}>
          <div className="space-y-3">
            <div>
              <Label>Nazwa</Label>
              <input className={inputCls} value={cycleDraft.name} placeholder="np. Baza, Specyficzny, Szlif"
                onChange={(e) => setCycleDraft({ ...cycleDraft, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Początek</Label>
                <input type="date" className={inputCls} value={cycleDraft.start}
                  onChange={(e) => setCycleDraft({ ...cycleDraft, start: e.target.value })} />
              </div>
              <div>
                <Label>Koniec</Label>
                <input type="date" className={inputCls} value={cycleDraft.end}
                  onChange={(e) => setCycleDraft({ ...cycleDraft, end: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Kolor</Label>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CYCLE_COLORS) as CycleColor[]).map((k) => (
                  <button key={k} type="button" aria-label={CYCLE_COLORS[k].label}
                    onClick={() => setCycleDraft({ ...cycleDraft, color: k })}
                    className="w-9 h-9 rounded-lg"
                    style={{
                      background: CYCLE_COLORS[k].bg,
                      border: `2px solid ${cycleDraft.color === k ? CYCLE_COLORS[k].fg : "transparent"}`,
                    }} />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button className={btnPrimary} disabled={busy || !cycleDraft.name.trim()} onClick={saveCycle}>Zapisz</button>
              {cycleDraft.id && <button className="px-4 py-2.5 text-sm rounded-lg text-red-700 font-semibold" onClick={deleteCycle}>Usuń</button>}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
