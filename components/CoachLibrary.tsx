"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnGhost, btnPrimary, inputCls, Label, Modal } from "@/components/shared";
import { loadTemplates } from "@/lib/data";
import { fmtKm, Template, typeInfo, WORKOUT_TYPES, WorkoutType } from "@/lib/workout";

type Draft = {
  id?: string; name: string; type: WorkoutType; description: string; distance: string; duration: string;
};

export default function CoachLibrary({ coachId }: { coachId: string }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { loadTemplates().then(setTemplates); }, []);

  async function save() {
    if (!draft || !draft.name.trim()) return;
    const payload = {
      name: draft.name.trim(), workout_type: draft.type,
      description: draft.description.trim() || null,
      distance_km: draft.distance ? Number(draft.distance.replace(",", ".")) : null,
      duration_minutes: draft.duration ? Number(draft.duration) : null,
    };
    const res = draft.id
      ? await supabase.from("workout_templates").update(payload).eq("id", draft.id)
      : await supabase.from("workout_templates").insert({ ...payload, coach_id: coachId, is_system: false });
    if (res.error) { setError(res.error.message); return; }
    setDraft(null);
    setTemplates(await loadTemplates());
  }

  async function remove() {
    if (!draft?.id) return;
    await supabase.from("workout_templates").delete().eq("id", draft.id);
    setDraft(null);
    setTemplates(await loadTemplates());
  }

  const mine = templates.filter((t) => !t.is_system);
  const system = templates.filter((t) => t.is_system);

  const Card = ({ t, editable }: { t: Template; editable: boolean }) => {
    const ti = typeInfo(t.workout_type);
    const inner = (
      <>
        <div className="text-xs font-semibold" style={{ color: ti.color }}>{ti.label}</div>
        <div className="font-semibold">{t.name}</div>
        <div className="text-xs text-muted">
          {[t.distance_km ? fmtKm(t.distance_km) : null, t.duration_minutes ? `${t.duration_minutes} min` : null]
            .filter(Boolean).join(" · ")}
        </div>
        {t.description && <div className="text-sm text-[#3A4540] mt-1 line-clamp-3">{t.description}</div>}
      </>
    );
    const style = { boxShadow: `inset 4px 0 0 ${ti.color}` };
    return editable ? (
      <button
        onClick={() => setDraft({
          id: t.id, name: t.name, type: t.workout_type, description: t.description ?? "",
          distance: t.distance_km?.toString() ?? "", duration: t.duration_minutes?.toString() ?? "",
        })}
        className="text-left bg-white border border-line rounded-xl px-4 py-3" style={style}>{inner}</button>
    ) : (
      <div className="bg-white border border-line rounded-xl px-4 py-3" style={style}>{inner}</div>
    );
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Biblioteka</h1>
          <p className="text-muted text-sm">Szablony treningów do przeciągania w kalendarzu.</p>
        </div>
        <button className={btnPrimary} onClick={() => setDraft({ name: "", type: "easy", description: "", distance: "", duration: "" })}>
          Nowy szablon
        </button>
      </header>
      {error && <p className="text-sm text-red-700">{error}</p>}

      <section>
        <h2 className="font-bold mb-2">Moje szablony</h2>
        {mine.length === 0 ? (
          <p className="text-sm text-muted">Brak. Dodaj własny lub zapisz trening z kalendarza jako szablon.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {mine.map((t) => <Card key={t.id} t={t} editable />)}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-bold mb-2">Biblioteka Firtel</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {system.map((t) => <Card key={t.id} t={t} editable={false} />)}
        </div>
      </section>

      {draft && (
        <Modal title={draft.id ? "Szablon" : "Nowy szablon"} onClose={() => setDraft(null)}>
          <div className="space-y-3">
            <div><Label>Nazwa</Label>
              <input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div><Label>Rodzaj</Label>
              <select className={inputCls} value={draft.type} onChange={(e) => setDraft({ ...draft, type: e.target.value as WorkoutType })}>
                {WORKOUT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select></div>
            <div><Label>Opis</Label>
              <textarea className={inputCls} rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Dystans (km)</Label>
                <input className={inputCls} inputMode="decimal" value={draft.distance} onChange={(e) => setDraft({ ...draft, distance: e.target.value })} /></div>
              <div><Label>Czas (min)</Label>
                <input className={inputCls} inputMode="numeric" value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: e.target.value })} /></div>
            </div>
            <div className="flex gap-2">
              <button className={btnPrimary} disabled={!draft.name.trim()} onClick={save}>Zapisz</button>
              {draft.id && <button className="px-4 py-2.5 text-sm rounded-lg text-red-700 font-semibold" onClick={remove}>Usuń</button>}
              <button className={btnGhost} onClick={() => setDraft(null)}>Anuluj</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
