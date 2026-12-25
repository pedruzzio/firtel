import { createClient } from "@supabase/supabase-js";

const STRAVA_CLIENT_ID = (process.env.STRAVA_CLIENT_ID ||
  process.env.NEXT_PUBLIC_STRAVA_CLIENT_ID) as string;
// Strava zapowiada nowy adres bazowy (https://api-v3.strava.com) od 4 stycznia 2027.
// Po tej dacie ustaw w Vercel zmienną STRAVA_API_BASE=https://api-v3.strava.com
const STRAVA_API_BASE = process.env.STRAVA_API_BASE || "https://www.strava.com/api/v3";
const STRAVA_CLIENT_SECRET = process.env.STRAVA_CLIENT_SECRET as string;

type StravaTokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number; // unix timestamp (seconds)
  athlete?: { id: number };
};

export async function exchangeCodeForToken(code: string): Promise<StravaTokenResponse> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      code,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) {
    throw new Error(`Strava token exchange failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export async function refreshStravaToken(refreshToken: string): Promise<StravaTokenResponse> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: STRAVA_CLIENT_ID,
      client_secret: STRAVA_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw new Error(`Strava token refresh failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

export async function fetchStravaActivities(accessToken: string, perPage = 30) {
  const res = await fetch(
    `${STRAVA_API_BASE}/athlete/activities?per_page=${perPage}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    throw new Error(`Strava activities fetch failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

/**
 * Supabase client acting AS the signed-in user (their JWT in the Authorization
 * header), so Row Level Security policies apply exactly as they would from
 * the browser. Used in server-side API routes instead of a service-role key,
 * so a route can never write data on behalf of a user it hasn't verified.
 */
export function supabaseForUser(accessToken: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false },
  });
}

export async function getUserIdFromToken(accessToken: string): Promise<string | null> {
  const client = supabaseForUser(accessToken);
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) return null;
  return data.user.id;
}

/** Zwraca ważny token dostępu Stravy zawodnika (odświeża, jeśli wygasł). */
export async function getValidStravaToken(client: any, userId: string): Promise<string | null> {
  const { data: c } = await client.from("strava_connections").select("*").eq("athlete_id", userId).maybeSingle();
  if (!c) return null;
  if (new Date(c.token_expires_at).getTime() > Date.now() + 60_000) return c.access_token as string;
  const r = await refreshStravaToken(c.refresh_token);
  await client
    .from("strava_connections")
    .update({
      access_token: r.access_token,
      refresh_token: r.refresh_token,
      token_expires_at: new Date(r.expires_at * 1000).toISOString(),
    })
    .eq("athlete_id", userId);
  return r.access_token;
}

export async function fetchStravaActivityDetail(accessToken: string, id: string) {
  const res = await fetch(`${STRAVA_API_BASE}/activities/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error(`Strava activity ${id}: ${res.status}`);
  return res.json();
}

/** Strumienie mogą nie istnieć (np. aktywność ręczna) - wtedy zwracamy null. */
export async function fetchStravaStreams(accessToken: string, id: string) {
  const keys = "time,distance,heartrate,velocity_smooth,altitude";
  const res = await fetch(
    `${STRAVA_API_BASE}/activities/${encodeURIComponent(id)}/streams?keys=${keys}&key_by_type=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) return null;
  return res.json();
}
