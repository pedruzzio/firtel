import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <h1 className="text-3xl font-semibold text-slate-900 mb-2">Firtel</h1>
        <p className="text-slate-600 mb-8">
          Plany treningowe, wyniki i komunikacja Twojej drużyny biegowej w
          jednym miejscu.
        </p>
        <div className="flex gap-3 justify-center">
          <Link
            href="/login"
            className="px-5 py-2.5 rounded-lg bg-brand-600 text-white font-medium hover:bg-brand-700 transition"
          >
            Zaloguj się
          </Link>
          <Link
            href="/register"
            className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 font-medium hover:border-slate-400 transition"
          >
            Załóż konto
          </Link>
        </div>
        <p className="mt-10 text-xs text-slate-500">
          <Link href="/regulamin" className="underline">Regulamin</Link>
          {" · "}
          <Link href="/prywatnosc" className="underline">Polityka prywatności</Link>
        </p>
      </div>
    </main>
  );
}
