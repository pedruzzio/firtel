import { NextRequest, NextResponse } from "next/server";
import { getUserIdFromToken, getValidStravaToken, supabaseForUser } from "@/lib/strava";

// Usuwa konto zalogowanego użytkownika. Najpierw (jeśli to zawodnik ze Strava) próbuje cofnąć
// autoryzację Strava, potem wywołuje funkcję bazy delete_my_account (kasuje konto, reszta kaskadowo).
export async function POST(req: NextRequest) {
  const accessToken = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!accessToken) return NextResponse.json({ error: "missing_token" }, { status: 401 });
  const userId = await getUserIdFromToken(accessToken);
  if (!userId) return NextResponse.json({ error: "invalid_session" }, { status: 401 });

  const client = supabaseForUser(accessToken);

  // Cofnięcie autoryzacji Strava (best effort: błąd nie blokuje usunięcia konta).
  try {
    const stravaToken = await getValidStravaToken(client, userId);
    if (stravaToken) {
      await fetch("https://www.strava.com/oauth/deauthorize", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ access_token: stravaToken }).toString(),
      });
    }
  } catch {
    /* ignorujemy */
  }

  const { error } = await client.rpc("delete_my_account");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
