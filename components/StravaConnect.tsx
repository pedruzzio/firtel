"use client";

import { fmtDate } from "@/lib/workout";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { LEGAL_VERSION } from "@/lib/legal";

type Activity = {
  id: string;
  activity_date: string;
  distance_km: number | null;
  duration_minutes: number | null;
  activity_type: string | null;
};

export default function StravaConnect({ athleteId }: { athleteId: string }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [showConsent, setShowConsent] = useState(false);

  useEffect(() => {
    checkConnection();
    loadActivities();

    const params = new URLSearchParams(window.location.search);
    if (params.get("strava_connected")) {
      setMessage("Konto Strava połączone! Kliknij „Synchronizuj”, żeby pobrać treningi.");
      window.history.replaceState({}, "", "/dashboard");
    }
    if (params.get("strava_error")) {
      setMessage("Nie udało się połączyć ze Stravą: " + params.get("strava_error"));
      window.history.replaceState({}, "", "/dashboard");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkConnection() {
    const { data } = await supabase
      .from("strava_connections")
      .select("athlete_id")
      .eq("athlete_id", athleteId)
      .maybeSingle();
    setConnected(!!data);
  }

  async function loadActivities() {
    const { data } = await supabase
      .from("strava_activities")
      .select("id, activity_date, distance_km, duration_minutes, activity_type")
      .eq("athlete_id", athleteId)
      .order("activity_date", { ascending: false })
      .limit(10);
    if (data) setActivities(data);
  }

  async function connect() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;

    const { error: consentError } = await supabase
      .from("consents")
      .insert({ user_id: session.user.id, kind: "strava", version: LEGAL_VERSION });
    if (consentError) {
      setMessage("Nie udało się zapisać zgody: " + consentError.message);
      return;
    }

    const clientId = process.env.NEXT_PUBLIC_STRAVA_CLIENT_ID;
    const redirectUri = `${window.location.origin}/api/strava/callback`;
    const authorizeUrl =
      `https://www.strava.com/oauth/authorize?client_id=${clientId}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code&approval_prompt=auto&scope=activity:read` +
      `&state=${encodeURIComponent(session.access_token)}`;

    window.location.href = authorizeUrl;
  }

  async function sync() {
    setSyncing(true);
    setMessage(null);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      setSyncing(false);
      return;
    }

    const res = await fetch("/api/strava/sync", {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    const result = await res.json();
    setSyncing(false);

    if (res.ok) {
      setMessage(`Zsynchronizowano ${result.synced} aktywności.`);
      loadActivities();
    } else {
      setMessage("Błąd synchronizacji: " + result.error);
    }
  }

  if (connected === null) return null;

  return (
    <div className="bg-white p-4 rounded-2xl border border-line">
      <div className="flex items-center justify-between">
        <h2 className="font-medium text-slate-900">Strava</h2>
        {connected ? (
          <button
            onClick={sync}
            disabled={syncing}
            className="px-3 py-1.5 text-sm rounded-lg bg-orange-600 text-white font-medium hover:bg-orange-700 disabled:opacity-60"
          >
            {syncing ? "Synchronizuję..." : "Synchronizuj"}
          </button>
        ) : (
          <button
            onClick={() => setShowConsent((v) => !v)}
            className="px-3 py-1.5 text-sm rounded-lg bg-orange-600 text-white font-medium hover:bg-orange-700"
          >
            Połącz ze Stravą
          </button>
        )}
      </div>

      {!connected && showConsent && (
        <div className="mt-3 space-y-2 text-sm text-slate-700">
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
            <span>
              Zgadzam się, aby Firtel pobierał moje aktywności ze Strava (tylko odczyt) i pokazywał je mnie oraz mojemu trenerowi w celu porównania planu z wykonaniem. Połączenie mogę w każdej chwili odłączyć w ustawieniach Strava.
            </span>
          </label>
          <button
            onClick={connect}
            disabled={!consent}
            className="px-3 py-1.5 text-sm rounded-lg bg-orange-600 text-white font-medium hover:bg-orange-700 disabled:opacity-50"
          >
            Przejdź do Strava
          </button>
        </div>
      )}

      {message && <p className="text-sm text-slate-600 mt-2">{message}</p>}

      {activities.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100">
          {activities.map((a) => (
            <li key={a.id} className="py-2 flex items-center justify-between text-sm">
              <span className="text-slate-700">
                {a.activity_type ?? "Aktywność"} · {fmtDate(a.activity_date)}
              </span>
              <span className="text-slate-500">
                {a.distance_km ? `${a.distance_km} km` : ""}
                {a.duration_minutes ? ` · ${a.duration_minutes} min` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
