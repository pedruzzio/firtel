"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Modal, btnGhost } from "@/components/shared";

export type Notif = {
  id: string;
  type: "log" | "comment" | "plan_changed" | "athlete_joined" | "relation_ended" | "group_invite" | "group_response";
  title: string;
  body: string | null;
  athlete_id: string | null;
  session_id: string | null;
  link_date: string | null;
  count: number;
  read_at: string | null;
  created_at: string;
  updated_at: string;
};

type Role = "coach" | "athlete";

// Typy, które użytkownik może wyciszyć. Zdarzenia o relacji (dołączenie, koniec współpracy) są zawsze włączone.
const MUTABLE: Record<Role, { key: string; label: string }[]> = {
  coach: [
    { key: "log", label: "Nowe wyniki zawodników" },
    { key: "comment", label: "Komentarze pod treningami" },
    { key: "group_response", label: "Odpowiedzi na wydarzenia grupowe" },
  ],
  athlete: [
    { key: "plan_changed", label: "Zmiany w planie" },
    { key: "comment", label: "Komentarze trenera" },
    { key: "group_invite", label: "Wydarzenia grupowe" },
  ],
};

const EMPTY: Record<Role, string> = {
  coach: "Na razie nic nowego. Tu pojawią się wyniki i komentarze zawodników oraz nowe osoby, które dołączą kodem zaproszenia.",
  athlete: "Na razie nic nowego. Tu pojawią się zmiany w planie i komentarze trenera.",
};

const TYPE_COLOR: Record<Notif["type"], string> = {
  log: "#2E7D4F",
  comment: "#25507C",
  plan_changed: "#C26A12",
  athlete_joined: "#0E6B5B",
  relation_ended: "#B3261E",
  group_invite: "#6A3F93",
  group_response: "#6A3F93",
};

function ago(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "teraz";
  if (min < 60) return `${min} min temu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} godz. temu`;
  const d = Math.floor(h / 24);
  if (d === 1) return "wczoraj";
  if (d < 7) return `${d} dni temu`;
  const dt = new Date(iso);
  return `${String(dt.getDate()).padStart(2, "0")}.${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

const COLS = "id,type,title,body,athlete_id,session_id,link_date,count,read_at,created_at,updated_at";

export default function NotificationBell({
  userId,
  role,
  onOpen,
  onNew,
}: {
  userId: string;
  role: Role;
  onOpen: (n: Notif) => void;
  onNew?: () => void;
}) {
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const [settings, setSettings] = useState(false);
  const [muted, setMuted] = useState<string[]>([]);
  const [mutedLoaded, setMutedLoaded] = useState(false);
  const newest = useRef<string | null>(null);
  const first = useRef(true);
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("notifications")
      .select(COLS)
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(30);
    const list = (data ?? []) as Notif[];
    setItems(list);
    const top = list.filter((n) => !n.read_at).reduce<string | null>((m, n) => (!m || n.updated_at > m ? n.updated_at : m), null);
    if (!first.current && top && (!newest.current || top > newest.current)) onNewRef.current?.();
    first.current = false;
    if (top) newest.current = top;
  }, [userId]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    const vis = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [load]);

  const unread = items.filter((n) => !n.read_at).length;

  async function markRead(n: Notif) {
    if (n.read_at) return;
    const now = new Date().toISOString();
    setItems((p) => p.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)));
    await supabase.from("notifications").update({ read_at: now }).eq("id", n.id);
  }

  async function markAll() {
    const now = new Date().toISOString();
    setItems((p) => p.map((x) => (x.read_at ? x : { ...x, read_at: now })));
    await supabase.from("notifications").update({ read_at: now }).eq("user_id", userId).is("read_at", null);
  }

  function pick(n: Notif) {
    markRead(n);
    setOpen(false);
    onOpen(n);
  }

  async function openSettings() {
    setSettings((s) => !s);
    if (!mutedLoaded) {
      const { data } = await supabase.from("notification_prefs").select("muted").eq("user_id", userId).maybeSingle();
      setMuted(((data as any)?.muted as string[] | undefined) ?? []);
      setMutedLoaded(true);
    }
  }

  async function toggle(key: string) {
    const next = muted.includes(key) ? muted.filter((k) => k !== key) : [...muted, key];
    setMuted(next);
    await supabase.from("notification_prefs").upsert({ user_id: userId, muted: next }, { onConflict: "user_id" });
  }

  return (
    <>
      <button
        onClick={() => { setOpen(true); load(); }}
        aria-label={unread > 0 ? `Powiadomienia, nieprzeczytane: ${unread}` : "Powiadomienia"}
        className="relative w-10 h-10 shrink-0 rounded-full border border-[#D5D3CA] bg-white flex items-center justify-center text-ink hover:bg-paper"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9Z" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B3261E] text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <Modal title="Powiadomienia" onClose={() => { setOpen(false); setSettings(false); }}>
          <div className="flex items-center justify-between gap-2 -mt-2 mb-3">
            <button
              onClick={markAll}
              disabled={unread === 0}
              className="text-sm font-semibold text-brand-600 disabled:text-muted disabled:opacity-60"
            >
              Oznacz wszystkie jako przeczytane
            </button>
            <button onClick={openSettings} className="text-sm font-semibold text-muted hover:text-ink">
              {settings ? "Ukryj ustawienia" : "Ustawienia"}
            </button>
          </div>

          {settings && (
            <div className="rounded-xl bg-paper border border-line p-3 mb-3 space-y-2">
              <p className="text-xs text-muted">Wybierz, o czym chcesz być informowany. Informacje o dołączeniu i zakończeniu współpracy są zawsze włączone.</p>
              {MUTABLE[role].map((m) => (
                <label key={m.key} className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-[#0E6B5B]"
                    checked={!muted.includes(m.key)}
                    onChange={() => toggle(m.key)}
                  />
                  {m.label}
                </label>
              ))}
            </div>
          )}

          {items.length === 0 ? (
            <p className="text-sm text-muted py-6 text-center">{EMPTY[role]}</p>
          ) : (
            <ul className="space-y-1.5 list-none p-0 m-0">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => pick(n)}
                    className={`w-full text-left rounded-xl border px-3.5 py-3 flex gap-3 items-start ${
                      n.read_at ? "bg-white border-line" : "bg-brand-50 border-[#BFDDD3]"
                    }`}
                  >
                    <span
                      className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: n.read_at ? "#D5D3CA" : TYPE_COLOR[n.type] }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read_at ? "font-medium" : "font-bold"} text-ink`}>{n.title}</span>
                      {n.body && <span className="block text-sm text-muted mt-0.5 break-words">{n.body}</span>}
                      <span className="block text-xs text-muted mt-1">{ago(n.updated_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4">
            <button onClick={() => { setOpen(false); setSettings(false); }} className={btnGhost}>
              Zamknij
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
