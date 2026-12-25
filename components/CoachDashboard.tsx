"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  invite_code: string | null;
};

type Athlete = {
  id: string;
  first_name: string | null;
  last_name: string | null;
};

type Plan = {
  id: string;
  name: string;
  description: string | null;
};

type Session = {
  id: string;
  session_date: string;
  title: string;
  description: string | null;
  planned_distance_km: number | null;
  planned_duration_minutes: number | null;
};

type SessionLog = {
  id: string;
  actual_distance_km: number | null;
  actual_duration_minutes: number | null;
  rpe: number | null;
  comment: string | null;
};

type Comment = {
  id: string;
  author_id: string;
  content: string;
  created_at: string;
};

type StravaActivity = {
  id: string;
  activity_date: string;
  distance_km: number | null;
  duration_minutes: number | null;
  activity_type: string | null;
};

export default function CoachDashboard({ profile }: { profile: Profile }) {
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [athleteActivities, setAthleteActivities] = useState<StravaActivity[]>([]);
  const [selectedAthlete, setSelectedAthlete] = useState<Athlete | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [logs, setLogs] = useState<Record<string, SessionLog>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});

  const [newPlanName, setNewPlanName] = useState("");
  const [newSessionDate, setNewSessionDate] = useState("");
  const [newSessionTitle, setNewSessionTitle] = useState("");
  const [newSessionDistance, setNewSessionDistance] = useState("");
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    loadAthletes();
  }, []);

  async function loadAthletes() {
    const { data } = await supabase
      .from("coach_athlete_links")
      .select("athlete_id, profiles!coach_athlete_links_athlete_id_fkey(id, first_name, last_name)")
      .eq("coach_id", profile.id)
      .eq("status", "active");

    if (data) {
      const list = data
        .map((row: any) => row.profiles)
        .filter(Boolean) as Athlete[];
      setAthletes(list);
    }
  }

  async function openAthlete(athlete: Athlete) {
    setSelectedAthlete(athlete);
    setSelectedPlan(null);
    setSessions([]);
    const { data } = await supabase
      .from("training_plans")
      .select("id, name, description")
      .eq("coach_id", profile.id)
      .eq("athlete_id", athlete.id)
      .order("created_at", { ascending: false });
    setPlans(data ?? []);

    const { data: activityData } = await supabase
      .from("strava_activities")
      .select("id, activity_date, distance_km, duration_minutes, activity_type")
      .eq("athlete_id", athlete.id)
      .order("activity_date", { ascending: false })
      .limit(10);
    setAthleteActivities(activityData ?? []);
  }

  async function createPlan() {
    if (!selectedAthlete || !newPlanName.trim()) return;
    const { data, error } = await supabase
      .from("training_plans")
      .insert({
        coach_id: profile.id,
        athlete_id: selectedAthlete.id,
        name: newPlanName.trim(),
      })
      .select("id, name, description")
      .single();
    if (!error && data) {
      setPlans([data, ...plans]);
      setNewPlanName("");
    }
  }

  async function openPlan(plan: Plan) {
    setSelectedPlan(plan);
    const { data } = await supabase
      .from("training_sessions")
      .select("id, session_date, title, description, planned_distance_km, planned_duration_minutes")
      .eq("plan_id", plan.id)
      .order("session_date", { ascending: true });
    setSessions(data ?? []);

    if (data) {
      for (const s of data) {
        loadLogAndComments(s.id);
      }
    }
  }

  async function loadLogAndComments(sessionId: string) {
    const { data: logData } = await supabase
      .from("session_logs")
      .select("id, actual_distance_km, actual_duration_minutes, rpe, comment")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (logData) {
      setLogs((prev) => ({ ...prev, [sessionId]: logData }));
    }

    const { data: commentData } = await supabase
      .from("session_comments")
      .select("id, author_id, content, created_at")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });
    if (commentData) {
      setComments((prev) => ({ ...prev, [sessionId]: commentData }));
    }
  }

  async function createSession() {
    if (!selectedPlan || !newSessionDate || !newSessionTitle.trim()) return;
    const { data, error } = await supabase
      .from("training_sessions")
      .insert({
        plan_id: selectedPlan.id,
        session_date: newSessionDate,
        title: newSessionTitle.trim(),
        planned_distance_km: newSessionDistance ? Number(newSessionDistance) : null,
      })
      .select("id, session_date, title, description, planned_distance_km, planned_duration_minutes")
      .single();
    if (!error && data) {
      setSessions([...sessions, data].sort((a, b) => a.session_date.localeCompare(b.session_date)));
      setNewSessionDate("");
      setNewSessionTitle("");
      setNewSessionDistance("");
    }
  }

  async function postComment(sessionId: string) {
    const content = commentDrafts[sessionId]?.trim();
    if (!content) return;
    const { data, error } = await supabase
      .from("session_comments")
      .insert({ session_id: sessionId, author_id: profile.id, content })
      .select("id, author_id, content, created_at")
      .single();
    if (!error && data) {
      setComments((prev) => ({
        ...prev,
        [sessionId]: [...(prev[sessionId] ?? []), data],
      }));
      setCommentDrafts((prev) => ({ ...prev, [sessionId]: "" }));
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
        <p className="text-sm text-slate-600">
          Twój kod zaproszenia dla zawodników:
        </p>
        <p className="text-2xl font-mono font-semibold tracking-widest text-brand-700 mt-1">
          {profile.invite_code}
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Przekaż ten kod zawodnikom — wpiszą go przy rejestracji, żeby się z Tobą połączyć.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
          <h2 className="font-medium text-slate-900 mb-3">Twoi zawodnicy</h2>
          {athletes.length === 0 && (
            <p className="text-sm text-slate-500">
              Nikt jeszcze nie dołączył Twoim kodem zaproszenia.
            </p>
          )}
          <ul className="space-y-1">
            {athletes.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => openAthlete(a)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                    selectedAthlete?.id === a.id
                      ? "bg-brand-50 text-brand-700 font-medium"
                      : "hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  {a.first_name} {a.last_name}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
          <h2 className="font-medium text-slate-900 mb-3">
            {selectedAthlete ? `Plany: ${selectedAthlete.first_name}` : "Plany treningowe"}
          </h2>
          {!selectedAthlete && (
            <p className="text-sm text-slate-500">Wybierz zawodnika z listy.</p>
          )}
          {selectedAthlete && (
            <>
              <ul className="space-y-1 mb-3">
                {plans.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => openPlan(p)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                        selectedPlan?.id === p.id
                          ? "bg-brand-50 text-brand-700 font-medium"
                          : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      {p.name}
                    </button>
                  </li>
                ))}
                {plans.length === 0 && (
                  <p className="text-sm text-slate-500">Brak planów — dodaj pierwszy.</p>
                )}
              </ul>
              <div className="flex gap-2">
                <input
                  value={newPlanName}
                  onChange={(e) => setNewPlanName(e.target.value)}
                  placeholder="Nazwa planu"
                  className="flex-1 px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  onClick={createPlan}
                  className="px-3 py-1.5 text-sm rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700"
                >
                  Dodaj
                </button>
              </div>
            </>
          )}
        </div>

        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 md:col-span-1">
          <h2 className="font-medium text-slate-900 mb-3">
            {selectedPlan ? `Jednostki: ${selectedPlan.name}` : "Jednostki treningowe"}
          </h2>
          {!selectedPlan && (
            <p className="text-sm text-slate-500">Wybierz plan, żeby dodać treningi.</p>
          )}
          {selectedPlan && (
            <div className="space-y-2">
              <input
                type="date"
                value={newSessionDate}
                onChange={(e) => setNewSessionDate(e.target.value)}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                value={newSessionTitle}
                onChange={(e) => setNewSessionTitle(e.target.value)}
                placeholder="Tytuł (np. Interwały 6x800m)"
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <input
                value={newSessionDistance}
                onChange={(e) => setNewSessionDistance(e.target.value)}
                placeholder="Dystans (km)"
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
              <button
                onClick={createSession}
                className="w-full px-3 py-1.5 text-sm rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700"
              >
                Dodaj trening
              </button>
            </div>
          )}
        </div>
      </div>

      {selectedAthlete && athleteActivities.length > 0 && (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <h2 className="font-medium text-slate-900 mb-3">
            Ostatnie aktywności ze Stravy: {selectedAthlete.first_name}
          </h2>
          <ul className="divide-y divide-slate-100">
            {athleteActivities.map((a) => (
              <li key={a.id} className="py-2 flex items-center justify-between text-sm">
                <span className="text-slate-700">
                  {a.activity_type ?? "Aktywność"} · {a.activity_date}
                </span>
                <span className="text-slate-500">
                  {a.distance_km ? `${a.distance_km} km` : ""}
                  {a.duration_minutes ? ` · ${a.duration_minutes} min` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selectedPlan && sessions.length > 0 && (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
          <h2 className="font-medium text-slate-900 mb-4">Szczegóły treningów</h2>
          <div className="space-y-4">
            {sessions.map((s) => (
              <div key={s.id} className="border border-slate-200 rounded-lg p-4">
                <div className="flex items-baseline justify-between">
                  <p className="font-medium text-slate-900">{s.title}</p>
                  <p className="text-xs text-slate-500">{s.session_date}</p>
                </div>
                {s.planned_distance_km && (
                  <p className="text-sm text-slate-600 mt-1">
                    Plan: {s.planned_distance_km} km
                  </p>
                )}

                {logs[s.id] ? (
                  <div className="mt-2 text-sm bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                    <p className="text-green-800">
                      Wykonano: {logs[s.id].actual_distance_km ?? "?"} km
                      {logs[s.id].actual_duration_minutes
                        ? `, ${logs[s.id].actual_duration_minutes} min`
                        : ""}
                      {logs[s.id].rpe ? `, RPE ${logs[s.id].rpe}/10` : ""}
                    </p>
                    {logs[s.id].comment && (
                      <p className="text-green-700 mt-1">„{logs[s.id].comment}”</p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 mt-2">Zawodnik jeszcze nie zalogował wyniku.</p>
                )}

                <div className="mt-3 space-y-1">
                  {(comments[s.id] ?? []).map((c) => (
                    <p key={c.id} className="text-sm text-slate-600">
                      <span className="font-medium">
                        {c.author_id === profile.id ? "Ty" : "Zawodnik"}:
                      </span>{" "}
                      {c.content}
                    </p>
                  ))}
                </div>

                <div className="flex gap-2 mt-2">
                  <input
                    value={commentDrafts[s.id] ?? ""}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))
                    }
                    placeholder="Dodaj komentarz..."
                    className="flex-1 px-2 py-1 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    onClick={() => postComment(s.id)}
                    className="px-3 py-1 text-sm rounded-lg border border-slate-300 hover:bg-slate-50"
                  >
                    Wyślij
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
