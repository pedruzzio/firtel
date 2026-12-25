"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import CoachAthletes from "@/components/CoachAthletes";
import CoachCalendar from "@/components/CoachCalendar";
import CoachLibrary from "@/components/CoachLibrary";
import { Modal, btnGhost } from "@/components/shared";
import AccountSection from "@/components/Account";
import { WelcomeCard } from "@/components/Onboarding";

export type CoachProfile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  invite_code: string | null;
};

export type AthleteLite = {
  id: string;
  first_name: string | null;
  last_name: string | null;
};

type View = "athletes" | "calendar" | "library";

export default function CoachApp({
  profile,
  onLogout,
}: {
  profile: CoachProfile;
  onLogout: () => void;
}) {
  const [view, setView] = useState<View>("athletes");
  const [athletes, setAthletes] = useState<AthleteLite[]>([]);
  const [athleteId, setAthleteId] = useState<string | null>(null);
  const [showInvite, setShowInvite] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("coach_athlete_links")
        .select("athlete_id, profiles!coach_athlete_links_athlete_id_fkey(id, first_name, last_name)")
        .eq("coach_id", profile.id)
        .eq("status", "active");
      const list = (data ?? []).map((r: any) => r.profiles).filter(Boolean) as AthleteLite[];
      setAthletes(list);
      if (list.length > 0) setAthleteId((cur) => cur ?? list[0].id);
      setLoaded(true);
    })();
  }, [profile.id]);

  function openAthlete(id: string) {
    setAthleteId(id);
    setView("calendar");
  }

  const nav: { key: View; label: string }[] = [
    { key: "athletes", label: "Zawodnicy" },
    { key: "calendar", label: "Kalendarz" },
    { key: "library", label: "Biblioteka" },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <nav className="md:w-56 md:shrink-0 bg-white border-b md:border-b-0 md:border-r border-line md:min-h-screen p-3 md:p-4 flex md:flex-col gap-1 items-center md:items-stretch overflow-x-auto">
        <div className="text-xl font-bold text-brand-600 md:px-3 md:pb-5 pr-3">Firtel</div>
        {nav.map((n) => (
          <button
            key={n.key}
            onClick={() => setView(n.key)}
            className={`text-left px-3 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap ${
              view === n.key ? "bg-brand-50 text-brand-600" : "text-muted hover:bg-paper"
            }`}
          >
            {n.label}
          </button>
        ))}
        <div className="md:flex-1" />
        <button
          onClick={() => setShowInvite(true)}
          className="px-3 py-2.5 rounded-lg border border-[#D5D3CA] text-sm font-semibold text-center whitespace-nowrap"
        >
          Zaproś zawodnika
        </button>
        <div className="hidden md:block px-3 pt-3 text-sm text-muted">
          {profile.first_name} · trener
        </div>
        <button onClick={() => setShowAccount(true)} className="px-3 py-2 text-sm text-muted hover:text-ink whitespace-nowrap">
          Konto i dane
        </button>
        <button onClick={onLogout} className="px-3 py-2 text-sm text-muted hover:text-ink whitespace-nowrap">
          Wyloguj się
        </button>
      </nav>

      <main className="flex-1 min-w-0 p-4 md:p-7">
        {loaded && view === "athletes" && (
          <div className="max-w-6xl mb-5">
            <WelcomeCard role="coach" userId={profile.id} onInvite={() => setShowInvite(true)} />
          </div>
        )}
        {!loaded ? (
          <p className="text-muted">Ładowanie...</p>
        ) : view === "athletes" ? (
          <CoachAthletes
            coachId={profile.id}
            athletes={athletes}
            onOpen={openAthlete}
            onInvite={() => setShowInvite(true)}
          />
        ) : view === "calendar" ? (
          <CoachCalendar
            coachId={profile.id}
            athletes={athletes}
            athleteId={athleteId}
            onSelectAthlete={setAthleteId}
            onInvite={() => setShowInvite(true)}
            onEnded={(id) => {
              const rest = athletes.filter((a) => a.id !== id);
              setAthletes(rest);
              setAthleteId(rest[0]?.id ?? null);
              if (rest.length === 0) setView("athletes");
            }}
          />
        ) : (
          <CoachLibrary coachId={profile.id} />
        )}
      </main>

      {showAccount && (
        <Modal title="Konto i dane" onClose={() => setShowAccount(false)}>
          <AccountSection />
        </Modal>
      )}

      {showInvite && (
        <Modal title="Zaproś zawodnika" onClose={() => setShowInvite(false)}>
          <p className="text-sm text-muted">Twój kod zaproszenia:</p>
          <p className="text-3xl font-mono font-bold tracking-widest text-brand-600 my-2">
            {profile.invite_code}
          </p>
          <p className="text-sm text-muted mb-4">
            Przekaż ten kod zawodnikowi. Wpisze go przy rejestracji i połączy się z Tobą.
          </p>
          <button onClick={() => setShowInvite(false)} className={btnGhost}>
            Zamknij
          </button>
        </Modal>
      )}
    </div>
  );
}
