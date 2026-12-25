"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

function randomInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez mylących znaków (0/O, 1/I)
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default function RegisterPage() {
  const router = useRouter();
  const [role, setRole] = useState<"coach" | "athlete">("athlete");
  const [coachCode, setCoachCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (role === "athlete" && coachCode.trim().length !== 6) {
      setError("Podaj poprawny 6-znakowy kod zaproszenia od trenera.");
      return;
    }

    setLoading(true);

    let coachId: string | null = null;

    // Dla zawodnika: najpierw sprawdzamy, czy kod zaproszenia istnieje.
    if (role === "athlete") {
      const { data: coachProfile, error: lookupError } = await supabase
        .from("profiles")
        .select("id")
        .eq("role", "coach")
        .eq("invite_code", coachCode.trim().toUpperCase())
        .maybeSingle();

      if (lookupError || !coachProfile) {
        setLoading(false);
        setError("Nie znaleziono trenera z takim kodem zaproszenia. Sprawdź kod i spróbuj ponownie.");
        return;
      }
      coachId = coachProfile.id;
    }

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (signUpError || !signUpData.user) {
      setLoading(false);
      setError(signUpError?.message ?? "Nie udało się utworzyć konta.");
      return;
    }

    const userId = signUpData.user.id;
    let myInviteCode: string | null = null;

    if (role === "coach") {
      // Próbujemy wygenerować unikalny kod zaproszenia (kilka prób na wypadek kolizji).
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = randomInviteCode();
        const { error: checkError } = await supabase
          .from("profiles")
          .insert({
            id: userId,
            first_name: firstName,
            last_name: lastName,
            role: "coach",
            invite_code: candidate,
          });
        if (!checkError) {
          myInviteCode = candidate;
          break;
        }
      }
      if (!myInviteCode) {
        setLoading(false);
        setError("Nie udało się wygenerować kodu zaproszenia. Spróbuj ponownie.");
        return;
      }
    } else {
      const { error: profileError } = await supabase.from("profiles").insert({
        id: userId,
        first_name: firstName,
        last_name: lastName,
        role: "athlete",
      });
      if (profileError) {
        setLoading(false);
        setError("Konto utworzone, ale profil nie zapisał się: " + profileError.message);
        return;
      }

      const { error: linkError } = await supabase.from("coach_athlete_links").insert({
        coach_id: coachId,
        athlete_id: userId,
        status: "active",
      });
      if (linkError) {
        setLoading(false);
        setError("Profil zapisany, ale połączenie z trenerem nie powiodło się: " + linkError.message);
        return;
      }
    }

    setLoading(false);
    router.push("/dashboard");
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white p-8 rounded-xl shadow-sm border border-slate-200"
      >
        <h1 className="text-xl font-semibold text-slate-900 mb-6">Załóż konto</h1>

        {error && (
          <p className="mb-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <label className="block text-sm text-slate-700 mb-1">Jestem</label>
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setRole("athlete")}
            className={`flex-1 py-2 rounded-lg border text-sm font-medium transition ${
              role === "athlete"
                ? "bg-brand-50 border-brand-500 text-brand-700"
                : "border-slate-300 text-slate-600"
            }`}
          >
            Zawodnikiem
          </button>
          <button
            type="button"
            onClick={() => setRole("coach")}
            className={`flex-1 py-2 rounded-lg border text-sm font-medium transition ${
              role === "coach"
                ? "bg-brand-50 border-brand-500 text-brand-700"
                : "border-slate-300 text-slate-600"
            }`}
          >
            Trenerem
          </button>
        </div>

        {role === "athlete" && (
          <>
            <label className="block text-sm text-slate-700 mb-1">
              Kod zaproszenia od trenera
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={coachCode}
              onChange={(e) => setCoachCode(e.target.value.toUpperCase())}
              placeholder="np. A7K9QZ"
              className="w-full mb-4 px-3 py-2 border border-slate-300 rounded-lg uppercase tracking-widest focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <p className="text-xs text-slate-500 -mt-3 mb-4">
              Kod dostajesz od swojego trenera po tym, jak założy konto.
            </p>
          </>
        )}

        {role === "coach" && (
          <p className="text-xs text-slate-500 mb-4">
            Po założeniu konta dostaniesz swój kod zaproszenia — przekażesz go
            zawodnikom, żeby mogli się z Tobą połączyć.
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-sm text-slate-700 mb-1">Imię</label>
            <input
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-sm text-slate-700 mb-1">Nazwisko</label>
            <input
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <label className="block text-sm text-slate-700 mb-1">Email</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full mb-4 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
        />

        <label className="block text-sm text-slate-700 mb-1">Hasło</label>
        <input
          type="password"
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full mb-6 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500"
        />

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700 transition disabled:opacity-60"
        >
          {loading ? "Tworzenie konta..." : "Załóż konto"}
        </button>

        <p className="mt-4 text-sm text-slate-600 text-center">
          Masz już konto?{" "}
          <Link href="/login" className="text-brand-600 font-medium">
            Zaloguj się
          </Link>
        </p>
      </form>
    </main>
  );
}
