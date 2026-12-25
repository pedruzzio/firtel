"use client";

import { useEffect, useState } from "react";
import { btnGhost, btnPrimary } from "@/components/shared";
import { RPE_SCALE } from "@/lib/workout";

// Karta powitalna: pokazuje się nowemu użytkownikowi, dopóki jej nie zamknie.
export function WelcomeCard({
  role, userId, onInvite,
}: {
  role: "coach" | "athlete";
  userId: string;
  onInvite?: () => void;
}) {
  const key = `firtel_welcome_${userId}`;
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === "1");
    } catch {
      setHidden(false);
    }
  }, [key]);

  function close() {
    setHidden(true);
    try { localStorage.setItem(key, "1"); } catch { /* ignore */ }
  }

  if (hidden) return null;

  const steps =
    role === "coach"
      ? [
          "Przekaż zawodnikowi swój kod zaproszenia. Wpisze go przy rejestracji i pojawi się na liście Zawodnicy.",
          "Zaplanuj pierwszy trening: wejdź w Kalendarz i kliknij „+ Dodaj” przy wybranym dniu. Cykle i szablony znajdziesz w Kalendarzu i Bibliotece.",
          "Zawodnik wpisuje wynik i ocenę wysiłku (RPE). Widzisz to w Zawodnicy, możesz skomentować trening i reagować na czerwone flagi.",
        ]
      : [
          "Treningi od trenera zobaczysz w zakładkach Dziś i Kalendarz. Gdy trener jeszcze nic nie dodał, zobaczysz tu pusty plan.",
          "Po treningu wpisz wynik i oceń wysiłek w skali RPE 1–10. Pod skalą jest krótkie objaśnienie, jak to ocenić.",
          "Opcjonalnie połącz Stravę w zakładce Ja. Wynik uzupełni się sam, a Ty tylko go zatwierdzasz.",
        ];

  return (
    <section className="bg-white border border-line rounded-2xl p-5 space-y-3" aria-label="Pierwsze kroki">
      <div>
        <h2 className="font-bold text-lg">Pierwsze kroki w Firtelu</h2>
        <p className="text-sm text-muted">Trzy rzeczy, od których warto zacząć.</p>
      </div>
      <ol className="space-y-2 text-sm">
        {steps.map((t, i) => (
          <li key={i} className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full bg-brand-50 text-brand-600 font-bold text-xs flex items-center justify-center">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2 pt-1">
        {role === "coach" && onInvite && (
          <button onClick={onInvite} className={btnPrimary}>Pokaż kod zaproszenia</button>
        )}
        <button onClick={close} className={btnGhost}>Rozumiem, zamknij</button>
      </div>
    </section>
  );
}

// Objaśnienie skali RPE pod przyciskami 1-10 w formularzu wyniku.
export function RpeHelp({ value }: { value: number | null }) {
  const [open, setOpen] = useState(false);
  const current = value != null ? RPE_SCALE.find((r) => value >= r.from && value <= r.to) : null;
  return (
    <div className="mt-2 text-xs text-muted">
      {current && (
        <p className="text-sm text-ink mb-1">
          <b>{value}/10: {current.label.toLowerCase()}</b>. {current.hint.charAt(0).toUpperCase() + current.hint.slice(1)}.
        </p>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} className="font-semibold text-brand-600 underline">
        {open ? "Ukryj objaśnienie skali" : "Jak ocenić wysiłek (RPE)?"}
      </button>
      {open && (
        <div className="mt-2 rounded-lg bg-paper border border-line p-3 space-y-1.5">
          <p>RPE to Twoja subiektywna ocena, jak ciężki był trening. Nie ma złych odpowiedzi, liczy się to, jak się czułeś.</p>
          {RPE_SCALE.map((r) => (
            <div key={r.from} className="flex gap-2">
              <span className="w-10 shrink-0 font-bold text-ink">{r.from === r.to ? r.from : `${r.from}–${r.to}`}</span>
              <span><b className="text-ink">{r.label}.</b> {r.hint.charAt(0).toUpperCase() + r.hint.slice(1)}.</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
