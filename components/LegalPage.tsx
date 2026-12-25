import Link from "next/link";
import { LegalDoc } from "@/lib/legal";

export default function LegalPage({ doc }: { doc: LegalDoc }) {
  return (
    <main className="min-h-screen px-4 py-10">
      <article className="max-w-2xl mx-auto bg-white border border-line rounded-2xl p-6 md:p-8">
        <Link href="/" className="text-sm text-brand-600 font-semibold">← Firtel</Link>
        <h1 className="text-2xl font-bold tracking-tight mt-3">{doc.title}</h1>
        <p className="text-sm text-muted mt-1">{doc.subtitle}</p>
        <p className="text-xs text-[#8A4F05] bg-[#FBEBCF] rounded-lg px-3 py-2 mt-4">
          Wersja robocza. Treść może się zmienić po weryfikacji prawnej. Fragmenty w [nawiasach kwadratowych] zostaną uzupełnione.
        </p>
        <div className="mt-6 space-y-6 text-sm leading-relaxed">
          {doc.blocks.map((b, i) => (
            <section key={i}>
              {b.h && <h2 className="font-bold text-base mb-2">{b.h}</h2>}
              {b.ol && (
                <ol className="list-decimal pl-5 space-y-1.5">
                  {b.ol.map((t, j) => <li key={j}>{t}</li>)}
                </ol>
              )}
              {b.p && b.p.map((t, j) => <p key={j} className={b.ol ? "mt-2" : ""}>{t}</p>)}
            </section>
          ))}
        </div>
      </article>
    </main>
  );
}
