"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Label, Modal } from "@/components/shared";
import {
  PlanSettings, DEFAULT_SETTINGS, sessionRowsFrom, WeekItem, weekItemsFrom, WeekSummary,
} from "@/lib/planning";
import {
  addDays, fmtDuration, fmtKm, fromISO, Session, startOfWeek, toISO, WORKOUT_TYPES, weekLabel,
} from "@/lib/workout";

// ------------------------------------------------------------------
// Panel obciążenia tygodnia na żywo
// ------------------------------------------------------------------
export function LoadPanel({
  summary,
  settings,
  onSettings,
}: {
  summary: WeekSummary;
  settings: PlanSettings;
  onSettings: () => void;
}) {
  const s = summary;
  const delta = s.loadDeltaPct;
  const kmDelta = s.kmDeltaPct;
  return (
    <div className="bg-white border border-line rounded-xl px-4 py-3 space-y-2">
      <div className="flex flex-wrap gap-x-8 gap-y-2 items-center">
        <div>
          <div className="text-xs text-muted">Plan tygodnia</div>
          <div className="font-bold text-lg">
            {fmtKm(s.plannedKm)}
            {s.plannedMin ? ` · ${fmtDuration(s.plannedMin)}` : ""}
          </div>
          {kmDelta != null && s.baselineKm != null && (
            <div className="text-xs text-muted">
              {kmDelta >= 0 ? "+" : ""}{kmDelta}% km wobec średniej z 4 tyg. ({fmtKm(s.baselineKm)})
            </div>
          )}
        </div>
        <div>
          <div className="text-xs text-muted">Obciążenie planowane (szacunek)</div>
          <div className="font-bold text-lg">
            {s.plannedLoad > 0 ? `~${s.plannedLoad.toLocaleString("pl-PL")}` : "–"}
            {s.baselineLoad != null && (
              <span className="font-medium text-muted text-sm">
                {" "}· średnia 4 tyg. {s.baselineLoad.toLocaleString("pl-PL")}{s.baselineIsEstimate ? " (część z planu)" : ""}
              </span>
            )}
          </div>
          {delta != null && (
            <div className="text-xs font-semibold" style={{ color: s.warn ? "#9C5A06" : "#5E6A65" }}>
              {delta >= 0 ? "+" : ""}{delta}% wobec średniej
            </div>
          )}
        </div>
        <div>
          <div className="text-xs text-muted">Wykonane</div>
          <div className="font-bold text-lg">
            {fmtKm(s.doneKm)}
            {s.actualLoad > 0 && <span className="font-medium text-muted text-sm"> · obciążenie {s.actualLoad.toLocaleString("pl-PL")}</span>}
          </div>
        </div>
        <button onClick={onSettings} className="ml-auto text-xs font-semibold text-muted hover:text-ink underline">
          Ustawienia obciążenia
        </button>
      </div>
      {s.warn && (
        <div className="rounded-lg bg-[#FBEBCF] text-[#8A4F05] text-sm px-3 py-2">
          Duży skok względem średniej z 4 poprzednich tygodni (próg {settings.threshold}%). To wskazówka, nie reguła: dla zawodnika po przerwie
          lub z krótkim tygodniem w tle taki skok może być w porządku.
        </div>
      )}
      <p className="text-xs text-muted">
        Obciążenie planowane = czas × założone RPE dla rodzaju treningu (np. spokojny {settings.rpe.easy}, tempo {settings.rpe.tempo}, interwały {settings.rpe.intervals}).
        Gdy trening ma tylko dystans, czas liczymy po {String(settings.pace).replace(".", ",")} min/km. Zawodnik poda prawdziwe RPE po treningu.
      </p>
    </div>
  );
}

// ------------------------------------------------------------------
// Ustawienia obciążenia
// ------------------------------------------------------------------
export function LoadSettingsModal({
  settings,
  onSave,
  onClose,
}: {
  settings: PlanSettings;
  onSave: (s: PlanSettings) => Promise<void>;
  onClose: () => void;
}) {
  const [rpe, setRpe] = useState<Record<string, string>>(
    Object.fromEntries(WORKOUT_TYPES.map((t) => [t.value, String(settings.rpe[t.value])]))
  );
  const [pace, setPace] = useState(String(settings.pace).replace(".", ","));
  const [threshold, setThreshold] = useState(String(settings.threshold));
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const next: PlanSettings = {
      rpe: Object.fromEntries(
        WORKOUT_TYPES.map((t) => {
          const v = Number(String(rpe[t.value]).replace(",", "."));
          return [t.value, Number.isFinite(v) ? Math.min(10, Math.max(0, v)) : DEFAULT_SETTINGS.rpe[t.value]];
        })
      ) as PlanSettings["rpe"],
      pace: Number(pace.replace(",", ".")) || DEFAULT_SETTINGS.pace,
      threshold: Number(threshold) || DEFAULT_SETTINGS.threshold,
    };
    await onSave(next);
    setBusy(false);
    onClose();
  }

  return (
    <Modal title="Ustawienia obciążenia" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Obciążenie planowane to szacunek: czas treningu × założone RPE. Ustaw wartości zgodne z Twoim planowaniem. Zawodnik i tak podaje prawdziwe RPE po treningu.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {WORKOUT_TYPES.filter((t) => t.value !== "rest").map((t) => (
            <div key={t.value}>
              <Label>RPE: {t.label}</Label>
              <input
                className={inputCls}
                inputMode="decimal"
                value={rpe[t.value]}
                onChange={(e) => setRpe({ ...rpe, [t.value]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Tempo do szacowania czasu (min/km)</Label>
            <input className={inputCls} inputMode="decimal" value={pace} onChange={(e) => setPace(e.target.value)} />
          </div>
          <div>
            <Label>Próg ostrzeżenia o skoku (%)</Label>
            <input className={inputCls} inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
          </div>
        </div>
        <div className="flex gap-2">
          <button className={btnPrimary} disabled={busy} onClick={save}>Zapisz</button>
          <button className={btnGhost} onClick={() => { setRpe(Object.fromEntries(WORKOUT_TYPES.map((t) => [t.value, String(DEFAULT_SETTINGS.rpe[t.value])]))); setPace(String(DEFAULT_SETTINGS.pace)); setThreshold(String(DEFAULT_SETTINGS.threshold)); }}>
            Przywróć domyślne
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------
// Kopiowanie tygodnia i szablony tygodnia
// ------------------------------------------------------------------
type WeekTemplate = { id: string; name: string; items: WeekItem[] };

export function WeekToolsModal({
  coachId,
  planId,
  monday,
  sessions,
  onClose,
  onDone,
}: {
  coachId: string;
  planId: string;
  monday: Date;
  sessions: Session[];
  onClose: () => void;
  onDone: (msg: string) => Promise<void> | void;
}) {
  const current = weekItemsFrom(sessions, monday);
  const [tab, setTab] = useState<"copy" | "templates">("copy");
  const [target, setTarget] = useState(toISO(addDays(monday, 7)));
  const [count, setCount] = useState("1");
  const [templates, setTemplates] = useState<WeekTemplate[]>([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const targetMonday = target ? startOfWeek(fromISO(target)) : null;
  const n = Math.min(8, Math.max(1, Number(count) || 1));
  const existing = targetMonday
    ? sessions.filter((s) => s.session_date >= toISO(targetMonday) && s.session_date <= toISO(addDays(targetMonday, 6))).length
    : 0;

  async function loadTemplates() {
    const { data } = await supabase
      .from("week_templates").select("id, name, items").eq("coach_id", coachId).order("created_at", { ascending: false });
    setTemplates((data ?? []) as WeekTemplate[]);
  }
  useEffect(() => { loadTemplates(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function insertItems(items: WeekItem[], times: number, label: string) {
    if (!targetMonday) return;
    setBusy(true);
    setErr(null);
    const rows = Array.from({ length: times }).flatMap((_, i) => sessionRowsFrom(items, addDays(targetMonday, 7 * i), planId, false));
    const { error } = await supabase.from("training_sessions").insert(rows);
    setBusy(false);
    if (error) { setErr("Nie udało się dodać treningów: " + error.message); return; }
    await onDone(`${label}: dodano ${rows.length} ${rows.length === 1 ? "trening" : "treningów"} jako szkic. Zawodnik zobaczy je po opublikowaniu.`);
    onClose();
  }

  async function saveTemplate() {
    if (!name.trim() || current.length === 0) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.from("week_templates").insert({ coach_id: coachId, name: name.trim(), items: current });
    setBusy(false);
    if (error) { setErr("Nie udało się zapisać szablonu: " + error.message); return; }
    setName("");
    await loadTemplates();
  }

  async function removeTemplate(id: string) {
    if (!window.confirm("Usunąć ten szablon tygodnia?")) return;
    await supabase.from("week_templates").delete().eq("id", id);
    await loadTemplates();
  }

  const targetBlock = (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label>Tydzień docelowy (dowolny dzień)</Label>
        <input type="date" className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} />
        {targetMonday && <p className="text-xs text-muted mt-1">{weekLabel(targetMonday)}</p>}
      </div>
      <div>
        <Label>Ile tygodni z rzędu</Label>
        <input className={inputCls} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
        <p className="text-xs text-muted mt-1">1–8</p>
      </div>
    </div>
  );

  return (
    <Modal title="Tydzień: kopiuj i szablony" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex gap-1.5">
          {([["copy", "Kopiuj ten tydzień"], ["templates", "Szablony tygodnia"]] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`flex-1 py-1.5 rounded-lg text-sm font-semibold ${tab === k ? "bg-brand-50 text-brand-600" : "bg-paper text-muted"}`}>
              {label}
            </button>
          ))}
        </div>
        {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}

        {tab === "copy" && (
          <>
            <p className="text-sm text-muted">
              Kopiujesz {current.length} {current.length === 1 ? "trening" : "treningów"} z tygodnia {weekLabel(monday)}. Kopie trafiają do szkiców.
            </p>
            {targetBlock}
            {existing > 0 && (
              <p className="text-sm text-[#8A4F05] bg-[#FBEBCF] rounded-lg px-3 py-2">
                W tygodniu docelowym jest już {existing} {existing === 1 ? "trening" : "treningów"}. Kopie zostaną dodane obok nich.
              </p>
            )}
            <button className={btnPrimary} disabled={busy || current.length === 0 || !targetMonday}
              onClick={() => insertItems(current, n, "Skopiowano tydzień")}>
              Kopiuj
            </button>
            {current.length === 0 && <p className="text-sm text-muted">Ten tydzień jest pusty, więc nie ma czego kopiować.</p>}
          </>
        )}

        {tab === "templates" && (
          <>
            <div className="rounded-xl border border-line p-3 space-y-2">
              <div className="text-sm font-bold">Zapisz ten tydzień jako szablon</div>
              <input className={inputCls} placeholder="np. Baza, tydzień ze zwiększonym wolumenem" value={name} onChange={(e) => setName(e.target.value)} />
              <button className={btnGhost} disabled={busy || !name.trim() || current.length === 0} onClick={saveTemplate}>
                Zapisz szablon ({current.length})
              </button>
              {current.length === 0 && <p className="text-xs text-muted">Ten tydzień jest pusty.</p>}
            </div>
            <div className="text-sm font-bold">Twoje szablony tygodnia</div>
            {templates.length === 0 && <p className="text-sm text-muted">Nie masz jeszcze szablonów tygodnia.</p>}
            {templates.length > 0 && targetBlock}
            <div className="space-y-2">
              {templates.map((t) => {
                const km = t.items.reduce((a, i) => a + (i.type === "rest" ? 0 : i.distance ?? 0), 0);
                return (
                  <div key={t.id} className="border border-line rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{t.name}</div>
                      <div className="text-xs text-muted">{t.items.length} treningów{km ? ` · ${fmtKm(km)}` : ""}</div>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button className={btnGhost} disabled={busy || !targetMonday} onClick={() => insertItems(t.items, n, `Szablon „${t.name}”`)}>Wstaw</button>
                      <button className="px-2 text-sm text-red-700 font-semibold" onClick={() => removeTemplate(t.id)}>Usuń</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
