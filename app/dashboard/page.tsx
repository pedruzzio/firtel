"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import CoachApp from "@/components/CoachApp";
import AthleteApp from "@/components/AthleteApp";

type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  role: "coach" | "athlete";
  invite_code: string | null;
};

export default function DashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data: profileData } = await supabase
        .from("profiles")
        .select("id, first_name, last_name, role, invite_code")
        .eq("id", user.id)
        .single();

      if (profileData) {
        setProfile(profileData as Profile);
      }
      setLoading(false);
    }
    load();
  }, [router]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-slate-500">Ładowanie...</p>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <p className="text-slate-500">Nie udało się wczytać profilu.</p>
      </main>
    );
  }

  return profile.role === "coach" ? (
    <CoachApp profile={profile} onLogout={handleLogout} />
  ) : (
    <AthleteApp profile={profile} onLogout={handleLogout} />
  );
}
