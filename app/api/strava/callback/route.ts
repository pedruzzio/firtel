import { NextRequest, NextResponse } from "next/server";
import { exchangeCodeForToken, getUserIdFromToken, supabaseForUser } from "@/lib/strava";

// Strava redirects here after the athlete approves the connection on
// strava.com. `state` carries the athlete's own Supabase access token
// (set client-side before redirecting to Strava), so this route can verify
// who the user is and write strictly as that user — never with a
// service-role key that could write to an arbitrary athlete_id.
export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(`${origin}/dashboard?strava_error=${encodeURIComponent(error)}`);
  }
  if (!code || !state) {
    return NextResponse.redirect(`${origin}/dashboard?strava_error=missing_code`);
  }

  const userId = await getUserIdFromToken(state);
  if (!userId) {
    return NextResponse.redirect(`${origin}/dashboard?strava_error=invalid_session`);
  }

  try {
    const tokenData = await exchangeCodeForToken(code);
    const client = supabaseForUser(state);

    const { error: upsertError } = await client.from("strava_connections").upsert(
      {
        athlete_id: userId,
        strava_athlete_id: tokenData.athlete?.id?.toString() ?? "unknown",
        access_token: tokenData.access_token,
        refresh_token: tokenData.refresh_token,
        token_expires_at: new Date(tokenData.expires_at * 1000).toISOString(),
      },
      { onConflict: "athlete_id" }
    );

    if (upsertError) {
      return NextResponse.redirect(
        `${origin}/dashboard?strava_error=${encodeURIComponent(upsertError.message)}`
      );
    }

    return NextResponse.redirect(`${origin}/dashboard?strava_connected=1`);
  } catch (e: any) {
    return NextResponse.redirect(`${origin}/dashboard?strava_error=${encodeURIComponent(e.message)}`);
  }
}
