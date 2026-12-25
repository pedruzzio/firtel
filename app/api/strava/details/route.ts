import { NextRequest, NextResponse } from "next/server";
import {
  fetchStravaActivityDetail,
  fetchStravaStreams,
  getUserIdFromToken,
  getValidStravaToken,
  supabaseForUser,
} from "@/lib/strava";
import { buildDetails } from "@/lib/details";

// Pobiera szczegóły (km-splity, okrążenia, strumienie) wskazanych aktywności zawodnika
// i zapisuje je w strava_activity_details. Maks. 5 aktywności na wywołanie (limity Stravy).
export async function POST(req: NextRequest) {
  const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!accessToken) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  const userId = await getUserIdFromToken(accessToken);
  if (!userId) return NextResponse.json({ error: "invalid_session" }, { status: 401 });

  let ids: string[] = [];
  try {
    const body = await req.json();
    ids = (Array.isArray(body?.activityIds) ? body.activityIds : [])
      .map((x: any) => String(x))
      .filter((x: string) => /^\d+$/.test(x))
      .slice(0, 5);
  } catch {
    return NextResponse.json({ error: "bad_body" }, { status: 400 });
  }
  if (ids.length === 0) return NextResponse.json({ saved: 0 });

  const client = supabaseForUser(accessToken);
  let stravaToken: string | null;
  try {
    stravaToken = await getValidStravaToken(client, userId);
  } catch (e: any) {
    return NextResponse.json({ error: "refresh_failed: " + e.message }, { status: 502 });
  }
  if (!stravaToken) return NextResponse.json({ error: "not_connected" }, { status: 400 });

  let saved = 0;
  const errors: string[] = [];
  for (const id of ids) {
    try {
      const act = await fetchStravaActivityDetail(stravaToken, id);
      const streams = await fetchStravaStreams(stravaToken, id);
      const d = buildDetails(act, streams);
      const { error } = await client.from("strava_activity_details").upsert(
        {
          athlete_id: userId,
          strava_activity_id: id,
          summary: d.summary,
          splits: d.splits,
          laps: d.laps,
          series: d.series,
          fetched_at: new Date().toISOString(),
        },
        { onConflict: "athlete_id,strava_activity_id" }
      );
      if (error) errors.push(`${id}: ${error.message}`);
      else saved++;
    } catch (e: any) {
      errors.push(`${id}: ${e.message}`);
    }
  }
  return NextResponse.json({ saved, errors });
}
