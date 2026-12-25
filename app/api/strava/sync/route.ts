import { NextRequest, NextResponse } from "next/server";
import {
  fetchStravaActivities,
  getUserIdFromToken,
  refreshStravaToken,
  supabaseForUser,
} from "@/lib/strava";

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");
  if (!accessToken) {
    return NextResponse.json({ error: "missing_token" }, { status: 401 });
  }

  const userId = await getUserIdFromToken(accessToken);
  if (!userId) {
    return NextResponse.json({ error: "invalid_session" }, { status: 401 });
  }

  const client = supabaseForUser(accessToken);

  const { data: connection, error: connError } = await client
    .from("strava_connections")
    .select("*")
    .eq("athlete_id", userId)
    .maybeSingle();

  if (connError || !connection) {
    return NextResponse.json({ error: "not_connected" }, { status: 400 });
  }

  let stravaAccessToken = connection.access_token as string;

  // Odśwież token, jeśli wygasł (Strava: access token ważny ok. 6 godzin).
  if (new Date(connection.token_expires_at).getTime() < Date.now()) {
    try {
      const refreshed = await refreshStravaToken(connection.refresh_token);
      stravaAccessToken = refreshed.access_token;
      await client
        .from("strava_connections")
        .update({
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token,
          token_expires_at: new Date(refreshed.expires_at * 1000).toISOString(),
        })
        .eq("athlete_id", userId);
    } catch (e: any) {
      return NextResponse.json({ error: "refresh_failed: " + e.message }, { status: 502 });
    }
  }

  let activities: any[];
  try {
    activities = await fetchStravaActivities(stravaAccessToken, 30);
  } catch (e: any) {
    return NextResponse.json({ error: "fetch_failed: " + e.message }, { status: 502 });
  }

  const rows = activities.map((a) => ({
    athlete_id: userId,
    strava_activity_id: a.id.toString(),
    activity_date: (a.start_date_local ?? a.start_date ?? "").slice(0, 10),
    distance_km: a.distance ? Math.round((a.distance / 1000) * 100) / 100 : null,
    duration_minutes: a.moving_time ? Math.round(a.moving_time / 60) : null,
    activity_type: a.type ?? a.sport_type ?? null,
    raw_data: a,
  }));

  if (rows.length > 0) {
    const { error: upsertError } = await client
      .from("strava_activities")
      .upsert(rows, { onConflict: "athlete_id,strava_activity_id" });
    if (upsertError) {
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }
  }

  return NextResponse.json({ synced: rows.length });
}
