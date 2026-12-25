"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { btnPrimary, inputCls, Label } from "@/components/shared";
import { COACH_PROFILE_COLS, CoachProfileRow } from "@/lib/profile";

function useCoachProfile(coachId: string | null) {
  const [profile, setProfile] = useState<CoachProfileRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    if (!coachId) { setProfile(null); setLoaded(true); return; }
    const { data } = await supabase.from("coach_profiles").select(COACH_PROFILE_COLS).eq("coach_id", coachId).maybeSingle();
    setProfile((data as CoachProfileRow | null) ?? null);
    setLoaded(true);
  }, [coachId]);
  useEffect(() => { load(); }, [load]);
  return { profile, loaded, load };
}

// Linki zaczynające się od https:// stają się klikalne, reszta tekstu zostaje zwykłym tekstem.
function LinkedText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\s+)/).map((part, i) =>
        /^https:\/\/[^\s]+$/i.test(part)
          ? <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow" className="text-brand-600 underline break-all">{part}</a>
          : <span key={i}>{part}</span>
      )}
    </>
  );
}

export function coachExperienceText(since: number | null): string | null {
  if (!since) return null;
  const years = new Date().getFullYear() - since;
  return years > 0 ? `Trenerem od ${since} roku (${years} ${years === 1 ? "rok" : years >= 2 && years <= 4 ? "lata" : "lat"})` : `Trenerem od ${since} roku`;
}

// ---------- Podgląd dla zawodnika ----------
export function CoachProfileCard({ coachId, coachName }: { coachId: string | null; coachName: string }) {
  const { profile, loaded } = useCoachProfile(coachId);
  if (!loaded || !profile) return null;
  const rows: [string, string | null][] = [
    ["Doświadczenie", coachExperienceText(profile.coaching_since)],
    ["Specjalizacja", profile.specializations],
    ["Wykształcenie", profile.education],
    ["Uprawnienia i kursy", profile.certifications],
    ["Miejscowość", profile.city],
    ["Linki", profile.links],
  ];
  const shown = rows.filter(([, v]) => v);
  if (!profile.bio && shown.length === 0) return null;
  return (
    <div className="space-y-2 rounded-xl bg-paper p-3">
      <div className="text-sm font-bold">O trenerze: {coachName}</div>
      {profile.bio && <p className="text-sm whitespace-pre-line">{profile.bio}</p>}
      <dl className="grid grid-cols-[130px_1fr] gap-x-3 gap-y-1 text-sm">
        {shown.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium whitespace-pre-line break-words">{k === "Linki" ? <LinkedText text={v as string} /> : v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// ---------- Edycja przez trenera ----------
export default function CoachProfileEditor({ coachId, name }: { coachId: string; name: string }) {
  const { profile, loaded, load } = useCoachProfile(coachId);
  const [f, setF] = useState({ bio: "", since: "", education: "", certs: "", spec: "", city: "", links: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded) return;
    setF({
      bio: profile?.bio ?? "", since: profile?.coaching_since?.toString() ?? "", education: profile?.education ?? "",
      certs: profile?.certifications ?? "", spec: profile?.specializations ?? "", city: profile?.city ?? "", links: profile?.links ?? "",
    });
  }, [loaded, profile]);

  async function save() {
    const since = f.since.trim() ? Number(f.since) : null;
    if (since != null && !(Number.isInteger(since) && since >= 1950 && since <= new Date().getFullYear())) {
      setErr("Rok rozpoczęcia pracy trenera wpisz jako rok, np. 2012."); return;
    }
    setBusy(true); setErr(null); setMsg(null);
    const { error } = await supabase.from("coach_profiles").upsert({
      coach_id: coachId, bio: f.bio.trim() || null, coaching_since: since, education: f.education.trim() || null,
      certifications: f.certs.trim() || null, specializations: f.spec.trim() || null, city: f.city.trim() || null,
      links: f.links.trim() || null, updated_at: new Date().toISOString(),
    }, { onConflict: "coach_id" });
    setBusy(false);
    if (error) { setErr("Nie udało się zapisać: " + error.message); return; }
    setMsg("Profil zapisany. Zawodnicy, z którymi współpracujesz, zobaczą go w zakładce „Ja”.");
    await load();
  }

  if (!loaded) return <p className="text-muted text-sm">Ładuję…</p>;
  return (
    <div className="space-y-4 max-w-2xl">
      <header>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Mój profil trenera</h1>
        <p className="text-sm text-muted">{name}. Wszystkie pola są opcjonalne. Widzą je zawodnicy, z którymi współpracujesz, nikt poza nimi.</p>
      </header>
      {msg && <div className="rounded-lg bg-brand-50 text-brand-700 text-sm px-3 py-2">{msg}</div>}
      {err && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</p>}
      <div className="bg-white border border-line rounded-2xl p-4 space-y-3">
        <div>
          <Label>O mnie</Label>
          <textarea className={inputCls} rows={4} maxLength={1500} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })}
            placeholder="Kilka zdań o Twoim podejściu do treningu i tym, z kim lubisz pracować" />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><Label>Trenerem od roku</Label><input className={inputCls} inputMode="numeric" placeholder="np. 2012" value={f.since} onChange={(e) => setF({ ...f, since: e.target.value })} /></div>
          <div><Label>Miejscowość</Label><input className={inputCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} placeholder="np. Poznań" /></div>
        </div>
        <div><Label>Specjalizacja</Label><input className={inputCls} value={f.spec} onChange={(e) => setF({ ...f, spec: e.target.value })} placeholder="np. biegi uliczne 5 km–maraton, początkujący, powroty po przerwie" /></div>
        <div><Label>Wykształcenie</Label><textarea className={inputCls} rows={2} value={f.education} onChange={(e) => setF({ ...f, education: e.target.value })} placeholder="np. AWF, kierunek sport, specjalność lekkoatletyka" /></div>
        <div><Label>Uprawnienia i kursy</Label><textarea className={inputCls} rows={2} value={f.certs} onChange={(e) => setF({ ...f, certs: e.target.value })} placeholder="np. trener II klasy PZLA, kurs trenerski RunningCoach" /></div>
        <div><Label>Linki (opcjonalnie)</Label><input className={inputCls} value={f.links} onChange={(e) => setF({ ...f, links: e.target.value })} placeholder="np. https://instagram.com/twoj_profil" /></div>
        <p className="text-xs text-muted">Linki zaczynające się od https:// będą klikalne. Nie wpisuj tu danych, których nie chcesz pokazywać zawodnikom.</p>
        <button className={btnPrimary} disabled={busy} onClick={save}>Zapisz profil</button>
      </div>
    </div>
  );
}
