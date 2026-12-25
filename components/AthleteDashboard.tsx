"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import StravaConnect from "@/components/StravaConnect";

type Profile = {
  id: string;
  first_name: string | null;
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
  actual_distance_km: string;
  actual_duration_minutes: string;
  rpe: string;
  comment: string;
};

type Comment = {
  id: string;
  author_id: string;
  content: string;
  created_at: string;
};

export default function AthleteDashboard({ profile }: { profile: Profile }) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [logDrafts, setLogDrafts] = useState<Record<string, SessionLog>>({});
  const [savedLogIds, setSavedLogIds] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    loadPlans();
  }, []);

  async function loadPlans() {
    const { data } = await supabase
      .from("training_plans")
      .select("id, name, description")
      .eq("athlete_id", profile.id)
      .order("created_at", { ascending: false });
    setPlans(data ?? []);
    if (data && data.length > 0) {
      openPlan(data[0]);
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
      .eq("athlete_id", profile.id)
      .maybeSingle();

    if (logData) {
      setSavedLogIds((prev) => ({ ...prev, [sessionId]: logData.id }));
      setLogDrafts((prev) => ({
        ...prev,
        [sessionId]: {
          id: logData.id,
          actual_distance_km: logData.actual_distance_km?.toString() ?? "",
          actual_duration_minutes: logData.actual_duration_minutes?.toString() ?? "",
          rpe: logData.rpe?.toString() ?? "",
          comment: logData.comment ?? "",
        },
      }));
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

  function updateDraft(sessionId: string, field: keyof SessionLog, value: string) {
    setLogDrafts((prev) => ({
      ...prev,
      [sessionId]: {
        ...(prev[sessionId] ?? {
          id: "",
          actual_distance_km: "",
          actual_duration_minutes: "",
          rpe: "",
          comment: "",
        }),
        [field]: value,
      },
    }));
  }

  async function saveLog(sessionId: string) {
    const draft = logDrafts[sessionId];
    if (!draft) return;

    const payload = {
      session_id: sessionId,
      athlete_id: profile.id,
      actual_distance_km: draft.actual_distance_km ? Number(draft.actual_distance_km) : null,
      actual_duration_minutes: draft.actual_duration_minutes
        ? Number(draft.actual_duration_minutes)
        : null,
      rpe: draft.rpe ? Number(draft.rpe) : null,
      comment: draft.comment || null,
    };

    const existingId = savedLogIds[sessionId];

    if (existingId) {
      await supabase.from("session_logs").update(payload).eq("id", existingId);
    } else {
      const { data } = await supabase
        .from("session_logs")
        .insert(payload)
        .select("id")
        .single();
      if (data) {
        setSavedLogIds((prev) => ({ ...prev, [sessionId]: data.id }));
      }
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

  if (plans.length === 0) {
    return (
      <div className="space-y-6">
        <StravaConnect athleteId={profile.id} />
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
          <p className="text-slate-600">
            Twój trener jeszcze nie przypisał Ci planu treningowego. Daj mu znać,
            że czekasz!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <StravaConnect athleteId={profile.id} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 md:col-span-1">
        <h2 className="font-medium text-slate-900 mb-3">Twoje plany</h2>
        <ul className="space-y-1">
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
        </ul>
      </div>

      <div className="md:col-span-2 space-y-4">
        {sessions.map((s) => {
          const draft = logDrafts[s.id] ?? {
            id: "",
            actual_distance_km: "",
            actual_duration_minutes: "",
            rpe: "",
            comment: "",
          };
          return (
            <div
              key={s.id}
              className="bg-white p-4 rounded-xl shadow-sm border border-slate-200"
            >
              <div className="flex items-baseline justify-between">
                <p className="font-medium text-slate-900">{s.title}</p>
                <p className="text-xs text-slate-500">{s.session_date}</p>
              </div>
              {s.planned_distance_km && (
                <p className="text-sm text-slate-600 mt-1">
                  Zaplanowany dystans: {s.planned_distance_km} km
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 mt-3">
                <input
                  value={draft.actual_distance_km}
                  onChange={(e) => updateDraft(s.id, "actual_distance_km", e.target.value)}
                  placeholder="Dystans (km)"
                  className="px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  value={draft.actual_duration_minutes}
                  onChange={(e) =>
                    updateDraft(s.id, "actual_duration_minutes", e.target.value)
                  }
                  placeholder="Czas (min)"
                  className="px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  value={draft.rpe}
                  onChange={(e) => updateDraft(s.id, "rpe", e.target.value)}
                  placeholder="RPE (1-10)"
                  className="px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <textarea
                value={draft.comment}
                onChange={(e) => updateDraft(s.id, "comment", e.target.value)}
                placeholder="Jak poszło?"
                className="w-full mt-2 px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                rows={2}
              />
              <button
                onClick={() => saveLog(s.id)}
                className="mt-2 px-3 py-1.5 text-sm rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700"
              >
                {savedLogIds[s.id] ? "Zaktualizuj wynik" : "Zapisz wynik"}
              </button>

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-1">
                {(comments[s.id] ?? []).map((c) => (
                  <p key={c.id} className="text-sm text-slate-600">
                    <span className="font-medium">
                      {c.author_id === profile.id ? "Ty" : "Trener"}:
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
          );
        })}
        {sessions.length === 0 && selectedPlan && (
          <p className="text-sm text-slate-500">
            Trener jeszcze nie dodał treningów do tego planu.
          </p>
        )}
      </div>
      </div>
    </div>
  );
}
