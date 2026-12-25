import Link from "next/link";

/* Strona startowa. Treść opisuje tylko to, co w aplikacji naprawdę działa.
   Makiety używają wymyślonych danych, nie zrzutów z kont testerów. */

const TYPE_COLORS = {
  easy: "#2E7D4F",
  tempo: "#C26A12",
  intervals: "#B3261E",
  long: "#25507C",
  rest: "#5E6A65",
} as const;

function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-5xl px-5 ${className}`}>{children}</div>;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-bold uppercase tracking-wider text-brand-600 mb-2">{children}</p>;
}

function Tick({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-[15px] text-ink leading-snug">
      <svg width="18" height="18" viewBox="0 0 18 18" className="shrink-0 mt-0.5" aria-hidden="true">
        <circle cx="9" cy="9" r="9" fill="#E1EFEA" />
        <path d="M5 9.3l2.6 2.6L13 6.5" fill="none" stroke="#0E6B5B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{children}</span>
    </li>
  );
}

/* ---------- makiety ---------- */

function MockFrame({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="m-0">
      <div className="rounded-2xl border border-line bg-white shadow-[0_10px_30px_-12px_rgba(28,35,33,0.25)] overflow-hidden">
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-line bg-paper">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D9D6CB]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D9D6CB]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#D9D6CB]" />
          <span className="ml-3 text-[11px] font-semibold text-muted">{label}</span>
        </div>
        {children}
      </div>
      <figcaption className="mt-2 text-xs text-muted text-center">Makieta z przykładowymi danymi</figcaption>
    </figure>
  );
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <div
      className="min-w-0 overflow-hidden rounded-md px-1.5 py-1 text-[10px] sm:text-[11px] leading-tight font-semibold"
      style={{ background: `${color}14`, color, borderLeft: `3px solid ${color}` }}
    >
      {children}
    </div>
  );
}

function CoachMock() {
  const days = ["Pon", "Wt", "Śr", "Czw", "Pt", "Sob", "Nd"];
  const cells: ({ c: string; t: string; s: string; d: string } | null)[] = [
    { c: TYPE_COLORS.easy, t: "Wolne", s: "W", d: "8" },
    { c: TYPE_COLORS.intervals, t: "Interwały", s: "I", d: "5×1" },
    null,
    { c: TYPE_COLORS.tempo, t: "Tempo", s: "T", d: "10" },
    { c: TYPE_COLORS.rest, t: "Wolne", s: "O", d: "—" },
    { c: TYPE_COLORS.easy, t: "Wolne", s: "W", d: "6" },
    { c: TYPE_COLORS.long, t: "Długie", s: "D", d: "18" },
  ];
  return (
    <MockFrame label="Panel trenera · Kalendarz">
      <div className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-sm font-bold text-ink">Ola Przykładowa</p>
            <p className="text-[11px] text-muted">Cykl: Przygotowanie do półmaratonu</p>
          </div>
          <span className="text-[11px] font-semibold text-brand-600 bg-brand-50 rounded-full px-2.5 py-1">Tydzień 6</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((d) => (
            <div key={d} className="text-[10px] font-semibold text-muted text-center">
              {d}
            </div>
          ))}
          {cells.map((c, i) =>
            c ? (
              <Pill key={i} color={c.c}>
                <span className="block"><span className="sm:hidden">{c.s}</span><span className="hidden sm:inline">{c.t}</span></span>
                <span className="block font-medium opacity-80">{c.d}<span className="hidden sm:inline">{c.d === "—" ? "" : " km"}</span></span>
              </Pill>
            ) : (
              <div key={i} className="rounded-md border border-dashed border-line min-h-[38px]" />
            )
          )}
        </div>
        <div className="mt-4 rounded-lg bg-paper border border-line p-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] text-muted">Wtorek · Interwały</p>
            <p className="text-sm font-semibold text-ink">Plan 5 km · wykonano 5,2 km</p>
          </div>
          <span className="text-[11px] font-bold text-white bg-brand-600 rounded-md px-2 py-1">RPE 8</span>
        </div>
        <p className="mt-2 text-[11px] text-muted">„Ostatnie dwa powtórzenia ciężko, reszta pod kontrolą.”</p>
      </div>
    </MockFrame>
  );
}

function AthleteMock() {
  return (
    <MockFrame label="Zawodnik · Dziś">
      <div className="p-4">
        <p className="text-[11px] text-muted">Czwartek</p>
        <div className="mt-1 rounded-xl border border-line p-3.5" style={{ borderLeft: `4px solid ${TYPE_COLORS.tempo}` }}>
          <p className="text-[11px] font-bold" style={{ color: TYPE_COLORS.tempo }}>
            Tempo
          </p>
          <p className="text-base font-bold text-ink mt-0.5">10 km, środkowe 6 km w tempie progowym</p>
          <p className="text-xs text-muted mt-1">Rozgrzewka 2 km, 6 km w 4:45/km, schłodzenie 2 km.</p>
        </div>
        <p className="mt-4 text-xs font-semibold text-ink">Jak ciężko było?</p>
        <div className="mt-1.5 grid grid-cols-10 gap-1">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className={`text-center text-[11px] font-bold rounded-md py-1.5 ${
                i === 5 ? "bg-brand-600 text-white" : "bg-paper text-muted border border-line"
              }`}
            >
              {i + 1}
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-lg bg-brand-50 text-brand-700 text-xs font-semibold px-3 py-2">
          Zatwierdź wynik i napisz trenerowi
        </div>
      </div>
    </MockFrame>
  );
}

/* ---------- strona ---------- */

const STEPS = [
  {
    n: "1",
    t: "Trener układa plan",
    d: "Tydzień po tygodniu, w kalendarzu, z cyklami i własną biblioteką treningów.",
  },
  {
    n: "2",
    t: "Zawodnik wykonuje i wpisuje",
    d: "Widzi, co ma zrobić dziś, zatwierdza wynik i ocenia, jak ciężko było (RPE).",
  },
  {
    n: "3",
    t: "Obaj widzą to samo",
    d: "Plan obok wykonania, komentarze pod treningiem i bieżące obciążenie w jednym miejscu.",
  },
];

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Czy Firtel jest płatny?",
    a: "Na etapie zamkniętych testów nie pobieramy żadnych opłat. Zasady po testach podamy z wyprzedzeniem, zanim cokolwiek się zmieni.",
  },
  {
    q: "Jak założyć konto?",
    a: "Na razie konta zakładamy tylko na kod. Trener potrzebuje kodu testera, a zawodnik kodu zaproszenia od swojego trenera. Kody testera dostają osoby zaproszone do testów.",
  },
  {
    q: "Czy muszę mieć Stravę?",
    a: "Nie. Wyniki możesz wpisywać ręcznie. Połączenie ze Stravą jest opcjonalne i wymaga Twojej zgody: Firtel podpowiada wtedy dopasowane aktywności, a Ty decydujesz, czy je zatwierdzić.",
  },
  {
    q: "Kto widzi moje dane?",
    a: (
      <>
        Zawodnik ma jednego trenera i tylko oni dwoje widzą jego plan i wyniki. Szczegóły opisuje{" "}
        <Link href="/prywatnosc" className="underline text-brand-600">
          polityka prywatności
        </Link>
        .
      </>
    ),
  },
  {
    q: "Mogę zmienić trenera albo usunąć konto?",
    a: "Tak. Współpracę z trenerem można zakończyć w aplikacji, a konto usunąć razem z danymi. Możesz też pobrać swoje dane.",
  },
  {
    q: "Czy jest aplikacja na telefon?",
    a: "Firtel działa w przeglądarce, także w telefonie. Osobnej aplikacji w sklepach na razie nie ma.",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* nagłówek */}
      <header>
        <Container className="flex items-center justify-between py-4">
          <Link href="/" className="text-xl font-bold tracking-tight text-ink">
            Firtel
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/login" className="px-3.5 py-2 text-sm font-semibold text-ink hover:text-brand-600">
              Zaloguj się
            </Link>
            <Link
              href="/register"
              className="px-3.5 py-2 text-sm rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700"
            >
              Mam kod
            </Link>
          </nav>
        </Container>
      </header>

      <main className="flex-1">
        {/* hero */}
        <section>
          <Container className="pt-10 pb-14 sm:pt-16 sm:pb-20 grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:items-center">
            <div>
              <p className="inline-block text-[11px] font-bold uppercase tracking-wider text-brand-600 bg-brand-50 rounded-full px-3 py-1 mb-4">
                Zamknięte testy
              </p>
              <h1 className="text-[34px] sm:text-5xl font-bold leading-[1.1] tracking-tight text-ink">
                Plan, wykonanie i rozmowa trenera z zawodnikiem w jednym miejscu
              </h1>
              <p className="mt-5 text-base sm:text-lg text-muted max-w-xl leading-relaxed">
                Firtel to portal dla trenerów biegowych i ich zawodników. Trener układa plan, zawodnik wpisuje wyniki, a obaj
                od razu widzą, co zostało wykonane i jak to poszło.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="px-5 py-3 rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700 transition"
                >
                  Zaloguj się
                </Link>
                <Link
                  href="/register"
                  className="px-5 py-3 rounded-lg border border-[#D5D3CA] bg-white text-ink font-semibold hover:bg-paper transition"
                >
                  Załóż konto
                </Link>
              </div>
              <p className="mt-3 text-xs text-muted">
                W czasie testów rejestracja wymaga kodu: trener dostaje kod testera, zawodnik kod zaproszenia od swojego trenera.
              </p>
            </div>
            <CoachMock />
          </Container>
        </section>

        {/* jak to działa */}
        <section className="bg-white border-y border-line">
          <Container className="py-14">
            <Eyebrow>Jak to działa</Eyebrow>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink max-w-2xl">Trzy kroki, bez arkuszy i wiadomości w kilku miejscach</h2>
            <ol className="mt-8 grid gap-4 sm:grid-cols-3 list-none p-0">
              {STEPS.map((s) => (
                <li key={s.n} className="rounded-xl border border-line bg-paper p-5">
                  <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-brand-600 text-white text-sm font-bold">
                    {s.n}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-ink">{s.t}</h3>
                  <p className="mt-1 text-sm text-muted leading-relaxed">{s.d}</p>
                </li>
              ))}
            </ol>
          </Container>
        </section>

        {/* dla trenera */}
        <section>
          <Container className="py-14">
            <Eyebrow>Dla trenera</Eyebrow>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink max-w-2xl">Cały plan i wszyscy zawodnicy pod ręką</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                ["Kalendarz tygodniowy", "Kolory typów treningu: wolne, tempo, interwały, długie, siła, zawody. Od razu widać rytm tygodnia."],
                ["Cykle i biblioteka", "Cykle treningowe i własna biblioteka treningów, z której plan składa się szybciej."],
                ["Plan obok wykonania", "Dystans, czas, RPE i komentarz zawodnika przy każdym treningu, także z dopasowaną aktywnością ze Stravy."],
                ["Rozmowa przy treningu", "Komentarze pod konkretnym treningiem zamiast wiadomości rozsianych po komunikatorach."],
              ].map(([t, d]) => (
                <div key={t} className="rounded-xl border border-line bg-white p-5">
                  <h3 className="text-base font-bold text-ink">{t}</h3>
                  <p className="mt-1 text-sm text-muted leading-relaxed">{d}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>

        {/* dla zawodnika */}
        <section className="bg-white border-y border-line">
          <Container className="py-14 grid gap-10 lg:grid-cols-2 lg:items-center">
            <div className="lg:order-2">
              <Eyebrow>Dla zawodnika</Eyebrow>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Wiesz, co robisz dziś i jak idzie cały tydzień</h2>
              <ul className="mt-5 space-y-3 list-none p-0">
                <Tick>Zakładka „Dziś” z dzisiejszym treningiem i opisem od trenera.</Tick>
                <Tick>Zatwierdzenie wyniku jednym ruchem, skala RPE z objaśnieniem i miejsce na uwagę dla trenera.</Tick>
                <Tick>Kalendarz całego planu oraz komentarze trenera przy treningach.</Tick>
                <Tick>Jeden trener i pełna kontrola: współpracę możesz zakończyć, a dane pobrać lub usunąć.</Tick>
              </ul>
            </div>
            <div className="lg:order-1">
              <AthleteMock />
            </div>
          </Container>
        </section>

        {/* Strava */}
        <section>
          <Container className="py-14">
            <div className="rounded-2xl border border-line bg-white p-6 sm:p-8 grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
              <div>
                <Eyebrow>Strava</Eyebrow>
                <h2 className="text-2xl font-bold tracking-tight text-ink">Połącz Stravę, jeśli chcesz oszczędzić sobie przepisywania</h2>
                <p className="mt-3 text-[15px] text-muted leading-relaxed">
                  Po połączeniu konta Firtel dopasowuje Twoje aktywności do zaplanowanych treningów i pokazuje je jako szkic do
                  potwierdzenia. W szczegółach widzisz m.in. odcinki i wykresy. Nic nie trafia do planu bez Twojego zatwierdzenia, a
                  połączenie możesz odłączyć w każdej chwili.
                </p>
              </div>
              <div className="rounded-xl bg-paper border border-line p-4 text-sm text-muted leading-relaxed">
                <p className="font-semibold text-ink mb-1">Opcjonalne i na Twoją zgodę</p>
                Firtel działa również bez Stravy: wyniki wpisujesz wtedy ręcznie.
              </div>
            </div>
          </Container>
        </section>

        {/* FAQ */}
        <section className="bg-white border-y border-line">
          <Container className="py-14 max-w-3xl">
            <Eyebrow>Pytania</Eyebrow>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Najczęstsze pytania</h2>
            <div className="mt-6 divide-y divide-line border-y border-line">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-ink">
                    {f.q}
                    <span className="text-brand-600 text-xl leading-none transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </summary>
                  <p className="mt-2 text-sm text-muted leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </Container>
        </section>

        {/* końcowe wezwanie */}
        <section>
          <Container className="py-14 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">Masz kod? Zaczynamy.</h2>
            <div className="mt-6 flex flex-wrap gap-3 justify-center">
              <Link href="/register" className="px-5 py-3 rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700 transition">
                Załóż konto
              </Link>
              <Link href="/login" className="px-5 py-3 rounded-lg border border-[#D5D3CA] bg-white text-ink font-semibold hover:bg-paper transition">
                Zaloguj się
              </Link>
            </div>
          </Container>
        </section>
      </main>

      {/* stopka */}
      <footer className="border-t border-line">
        <Container className="py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <span>© {new Date().getFullYear()} Firtel</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href="/regulamin" className="underline">
              Regulamin
            </Link>
            <Link href="/prywatnosc" className="underline">
              Polityka prywatności
            </Link>
          </span>
        </Container>
      </footer>
    </div>
  );
}
