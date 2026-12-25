"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Comment, typeInfo } from "@/lib/workout";

export const inputCls =
  "w-full px-3 py-2 text-sm bg-white border border-[#D5D3CA] rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500";

export const btnPrimary =
  "px-4 py-2.5 text-sm rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-50";

export const btnGhost =
  "px-4 py-2.5 text-sm rounded-lg border border-[#D5D3CA] bg-white font-semibold text-ink hover:bg-paper disabled:opacity-50";

export function Avatar({ first, last, size = 38 }: { first?: string | null; last?: string | null; size?: number }) {
  const ini = `${(first ?? "?").charAt(0)}${(last ?? "").charAt(0)}`.toUpperCase();
  return (
    <div
      className="rounded-full bg-brand-50 text-brand-600 font-bold flex items-center justify-center shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {ini}
    </div>
  );
}

export function TypeBadge({ type }: { type: string }) {
  const t = typeInfo(type);
  return (
    <span className="text-xs font-semibold" style={{ color: t.color }}>
      {t.label}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Zamknij" className="text-muted text-2xl leading-none px-2">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-muted mb-1">{children}</label>;
}

export function CommentThread({
  sessionId,
  comments,
  meId,
  otherName,
  onPosted,
}: {
  sessionId: string;
  comments: Comment[];
  meId: string;
  otherName: string;
  onPosted: (c: Comment) => void;
}) {
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  async function post() {
    const content = draft.trim();
    if (!content) return;
    setBusy(true);
    const { data, error } = await supabase
      .from("session_comments")
      .insert({ session_id: sessionId, author_id: meId, content })
      .select("id, session_id, author_id, content, created_at")
      .single();
    setBusy(false);
    if (!error && data) {
      onPosted(data as Comment);
      setDraft("");
    }
  }

  return (
    <div className="space-y-2">
      {comments.map((c) => {
        const mine = c.author_id === meId;
        return (
          <div key={c.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                mine ? "bg-brand-50 text-ink" : "bg-paper text-ink"
              }`}
            >
              {!mine && <div className="text-xs font-semibold text-muted">{otherName}</div>}
              {c.content}
            </div>
          </div>
        );
      })}
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && post()}
          placeholder="Napisz komentarz..."
          className={inputCls}
        />
        <button onClick={post} disabled={busy || !draft.trim()} className={btnGhost}>
          Wyślij
        </button>
      </div>
    </div>
  );
}
