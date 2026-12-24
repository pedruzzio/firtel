# Firtel — wersja 2 (model trener-zawodnik)

Portal dla trenerów biegowych pracujących indywidualnie (1:1) ze swoimi
zawodnikami. Trener rozpisuje plany i treningi, zawodnik loguje wyniki i
komentuje — bez modelu drużynowego.

## 1. Baza danych

Projekt Supabase: organizacja **Firtel**, projekt `qzeedjbddyjeagzztpar`.

Migracja `003_v2_coach_athlete_model.sql` została już uruchomiona bezpośrednio
w Supabase (24.12.2026) — kasuje stary model drużynowy i tworzy 9 nowych
tabel + 25 polityk RLS. Nie trzeba jej uruchamiać ponownie, chyba że
odtwarzasz bazę od zera.

W **Authentication → Sign In / Providers** opcja "Confirm email" jest
wyłączona na czas testów — nowe konta są aktywne od razu, bez potwierdzania
mailem. Przed szerszym udostępnieniem warto ją włączyć z powrotem.

## 2. Zmienne środowiskowe

Skopiuj `.env.local.example` jako `.env.local` i uzupełnij wartościami z
Supabase: **Project Settings → API** (Project URL oraz `anon public` key).

Do integracji Stravy dojdź jeszcze Client ID i Client Secret z
**https://www.strava.com/settings/api** (masz już te wartości). W tych samych
ustawieniach, w polu **Authorization Callback Domain**, wpisz domenę (bez
`https://` i bez ścieżki):
- `localhost` — przy pracy lokalnej
- Twoja domena z Vercel (np. `firtel-app.vercel.app`) — po wdrożeniu

**Client Secret nigdy nie trafia do przeglądarki** (zmienna bez prefiksu
`NEXT_PUBLIC_`) — używany jest wyłącznie po stronie serwera w
`/api/strava/callback` i `/api/strava/sync`. Przy wdrożeniu na Vercel dodaj
`STRAVA_CLIENT_SECRET` tylko tam, w Environment Variables — nie w kodzie.

## 3. Jak działa rejestracja

- **Trener** zakłada konto i dostaje wygenerowany 6-znakowy kod zaproszenia
  (widoczny w panelu po zalogowaniu).
- **Zawodnik** przy rejestracji wpisuje kod zaproszenia trenera — system
  automatycznie tworzy powiązanie (`coach_athlete_links`).

## 4. Uruchomienie lokalnie (opcjonalne)

Wymaga Node.js 18+.

```
npm install
npm run dev
```

Aplikacja dostępna pod http://localhost:3000

## 5. Wdrożenie na Vercel

1. Wgraj zawartość tego folderu do repozytorium GitHub (`pedruzzio/firtel`)
2. W Vercel: projekt połączony z tym repozytorium
3. Environment Variables w Vercel: te same co w `.env.local`
4. Deploy

## 6. Jak działa integracja ze Stravą

- Zawodnik w swoim panelu klika "Połącz ze Stravą" → zostaje przekierowany na
  stronę autoryzacji Strava → po zgodzie wraca na `/api/strava/callback`,
  które wymienia kod na tokeny i zapisuje je w `strava_connections`
- Przycisk "Synchronizuj" pobiera ostatnie 30 aktywności ze Stravy
  (`/api/strava/sync`) i zapisuje je w `strava_activities`; token odświeżany
  automatycznie, gdy wygasł
- Trener widzi ostatnie aktywności zawodnika w swoim panelu po wybraniu go
  z listy (sekcja "Ostatnie aktywności ze Stravy")
- Zakres uprawnień (`scope=activity:read`) daje dostęp tylko do odczytu
  aktywności — bez możliwości zapisu czy zmian na koncie Strava zawodnika

## 7. Co dalej (patrz dokumentacja-projektu.md)

- Feed społecznościowy (tabela `athlete_follows` przygotowana, niepodłączona w kodzie)
- Automatyczna/cykliczna synchronizacja Stravy (obecnie ręczna, na żądanie)
