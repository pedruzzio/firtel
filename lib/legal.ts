// Treści dokumentów prawnych. WERSJA ROBOCZA do czasu weryfikacji przez prawnika.
// Po zmianie treści zwiększ LEGAL_VERSION (zapisuje się razem ze zgodą użytkownika).
export const LEGAL_VERSION = "1.0-draft";

export type LegalBlock = { h?: string; p?: string[]; ol?: string[] };
export type LegalDoc = { title: string; subtitle: string; blocks: LegalBlock[] };

export const REGULAMIN: LegalDoc = {
  title: "Regulamin serwisu Firtel",
  subtitle: "Wersja testowa. Obowiązuje od [data publikacji]. Wersja 1.0 (robocza).",
  blocks: [
    {
      h: "1. Postanowienia ogólne",
      ol: [
        "Serwis Firtel, dostępny pod adresem firtel.vercel.app (dalej: „Serwis”), umożliwia trenerom biegowym planowanie treningów i kontakt z zawodnikami oraz zawodnikom prowadzenie dziennika treningowego.",
        "Usługodawcą jest [imię i nazwisko / nazwa firmy, adres, NIP], e-mail: [adres kontaktowy] (dalej: „Usługodawca”).",
        "Serwis działa w wersji testowej. Usługi są w tej fazie nieodpłatne.",
        "Z Serwisu mogą korzystać osoby pełnoletnie.",
      ],
    },
    {
      h: "2. Konto i role",
      ol: [
        "Konto zakłada się przez formularz rejestracji, podając imię, nazwisko, adres e-mail i hasło. Użytkownik wybiera rolę: zawodnik albo trener.",
        "Konto trenera w fazie testów wymaga kodu testera przekazanego przez Usługodawcę. Kod jest jednorazowy.",
        "Zawodnik łączy się z trenerem, wpisując kod zaproszenia trenera. Zawodnik może mieć jednego aktywnego trenera naraz.",
        "Zawodnik i trener mogą w każdej chwili zakończyć współpracę w Serwisie. Po zakończeniu trener nie widzi już planu ani treningów zawodnika.",
        "Użytkownik zobowiązuje się podawać prawdziwe dane, chronić hasło i nie udostępniać konta innym osobom.",
      ],
    },
    {
      h: "3. Zasady korzystania",
      ol: [
        "Zakazane jest wprowadzanie treści bezprawnych, naruszających prawa osób trzecich lub dobra osobiste, oraz prób obejścia zabezpieczeń Serwisu.",
        "Użytkownik odpowiada za treść wpisów i komentarzy, które dodaje.",
        "Usługodawca może zablokować konto, które narusza Regulamin, po wcześniejszym wezwaniu do zaprzestania naruszeń, a w razie poważnego naruszenia także bez wezwania.",
      ],
    },
    {
      h: "4. Charakter usługi i odpowiedzialność za zdrowie",
      ol: [
        "Serwis jest narzędziem do zapisywania i przekazywania planów oraz wyników treningów. Nie jest wyrobem medycznym i nie udziela porad medycznych ani dietetycznych.",
        "Treść planów treningowych tworzy trener. Usługodawca nie ocenia ich i nie odpowiada za ich dobór. Zawodnik sam decyduje, czy i jak wykona trening, i powinien dostosować obciążenie do stanu zdrowia. W razie wątpliwości zasięga porady lekarza.",
        "Usługodawca dołoży należytej staranności w utrzymaniu Serwisu, ale w fazie testów nie gwarantuje stałej dostępności ani braku błędów. Dane mogą zostać wyzerowane w związku z pracami nad Serwisem, o czym Usługodawca poinformuje z wyprzedzeniem, o ile to możliwe.",
      ],
    },
    {
      h: "5. Integracja ze Stravą",
      ol: [
        "Zawodnik może dobrowolnie połączyć konto Strava. Serwis pobiera wtedy aktywności w zakresie niezbędnym do porównania planu z wykonaniem treningu (odczyt aktywności, bez prawa zapisu).",
        "Połączenie można w każdej chwili odłączyć w ustawieniach Strava, a dane pobrane ze Strava zostaną usunięte z Serwisu [zgodnie z opisem w Polityce prywatności].",
        "Strava jest serwisem niezależnym od Usługodawcy i podlega jej własnym warunkom. Dane ze Strava są oznaczane w Serwisie jako pochodzące ze Strava.",
      ],
    },
    {
      h: "6. Usunięcie konta",
      p: [
        "Użytkownik może w każdej chwili usunąć konto w Serwisie (zakładka „Ja” u zawodnika, menu u trenera). Usunięcie jest trwałe i obejmuje dane konta, plany, wyniki treningów i komentarze związane z kontem. [Skutki usunięcia konta trenera dla historii zawodników: do rozstrzygnięcia.]",
      ],
    },
    {
      h: "7. Dane osobowe",
      p: ["Zasady przetwarzania danych osobowych opisuje Polityka prywatności dostępna pod adresem /prywatnosc."],
    },
    {
      h: "8. Reklamacje",
      p: [
        "Reklamacje dotyczące działania Serwisu można zgłaszać na adres [e-mail]. Usługodawca odpowiada w ciągu 14 dni. Zgłoszenie powinno zawierać adres e-mail konta i opis problemu.",
      ],
    },
    {
      h: "9. Zmiany Regulaminu i postanowienia końcowe",
      ol: [
        "Usługodawca może zmienić Regulamin z ważnych przyczyn (zmiany prawa, zmiany funkcji Serwisu). O zmianie informuje w Serwisie z 14-dniowym wyprzedzeniem. Użytkownik, który nie akceptuje zmian, może usunąć konto.",
        "Prawem właściwym jest prawo polskie. Konsumentom przysługują uprawnienia wynikające z bezwzględnie obowiązujących przepisów.",
        "Regulamin w aktualnej wersji jest dostępny w Serwisie i można go pobrać oraz utrwalić.",
      ],
    },
  ],
};

export const PRYWATNOSC: LegalDoc = {
  title: "Polityka prywatności serwisu Firtel",
  subtitle: "Wersja testowa. Obowiązuje od [data publikacji]. Wersja 1.0 (robocza).",
  blocks: [
    {
      h: "1. Administrator",
      p: [
        "Administratorem Twoich danych osobowych jest [imię i nazwisko / nazwa firmy, adres, NIP], e-mail: [adres kontaktowy] (dalej: „Administrator”). Administrator nie wyznaczył inspektora ochrony danych.",
      ],
    },
    {
      h: "2. Jakie dane przetwarzamy, po co i na jakiej podstawie",
      ol: [
        "Imię, nazwisko, adres e-mail, hasło (przechowywane w postaci zaszyfrowanej), rola (trener lub zawodnik), kod zaproszenia, informacja o połączeniu trener–zawodnik. Cel: założenie i prowadzenie konta, logowanie, łączenie trenera z zawodnikiem. Podstawa: art. 6 ust. 1 lit. b RODO (umowa o świadczenie usługi).",
        "Plany treningowe, wyniki treningów (dystans, czas, tętno, przewyższenie, ocena wysiłku RPE, notatki), komentarze trenera i zawodnika. Cel: prowadzenie dziennika treningowego i współpracy trenera z zawodnikiem. Podstawa: art. 6 ust. 1 lit. b RODO. Dane o tętnie i obciążeniu mogą dotyczyć zdrowia: art. 9 ust. 2 lit. a RODO (wyraźna zgoda) [do potwierdzenia].",
        "Dane z konta Strava (daty, rodzaj, dystans, czas, tętno, przewyższenie, podział na kilometry i okrążenia, dane przebiegu) oraz tokeny dostępu do Strava. Cel: porównanie planu z wykonaniem, wyświetlenie przebiegu treningu. Tylko po podłączeniu Strava przez zawodnika. Podstawa: art. 6 ust. 1 lit. a RODO (zgoda).",
        "Adres IP, dane techniczne żądań, dzienniki błędów. Cel: bezpieczeństwo i stabilność Serwisu. Podstawa: art. 6 ust. 1 lit. f RODO (uzasadniony interes).",
        "Zapis zgód (data i wersja dokumentów). Cel: wykazanie, że użytkownik zaakceptował Regulamin i Politykę. Podstawa: art. 6 ust. 1 lit. c i f RODO.",
      ],
      p: ["Podanie danych konta jest dobrowolne, ale niezbędne do korzystania z Serwisu. Podłączenie Strava jest dobrowolne."],
    },
    {
      h: "3. Kto widzi Twoje dane",
      ol: [
        "Trener. Zawodnik jest widoczny dla trenera, z którym jest połączony: jego plan, wyniki, komentarze i, jeśli zawodnik podłączył Strava, dane przebiegu treningu [do potwierdzenia]. Po zakończeniu współpracy trener traci dostęp.",
        "Dostawcy techniczni (podmioty przetwarzające): Supabase (baza danych i uwierzytelnianie, region Sztokholm, UE) oraz Vercel Inc. (hosting aplikacji, USA). Przekazanie danych do USA odbywa się na podstawie [standardowych klauzul umownych / Data Privacy Framework: do potwierdzenia].",
        "Strava Inc. (USA) jako niezależny serwis, z którego pobieramy dane na Twoje polecenie. Strava ma własną politykę prywatności.",
        "Nie sprzedajemy danych, nie używamy ich do reklam i nie przekazujemy ich do modeli sztucznej inteligencji.",
      ],
    },
    {
      h: "4. Jak długo przechowujemy dane",
      ol: [
        "Dane konta i treningowe: do czasu usunięcia konta przez Ciebie.",
        "Dane pobrane ze Strava: [do rozstrzygnięcia: obecnie do usunięcia konta lub odłączenia Strava; polityka Strava dopuszcza trzymanie danych w pamięci podręcznej do 7 dni].",
        "Po usunięciu konta dane są trwale kasowane z bazy. Kopie zapasowe dostawcy mogą istnieć do [okres: do sprawdzenia].",
        "Dzienniki techniczne: do [okres] dni.",
      ],
    },
    {
      h: "5. Twoje prawa",
      p: [
        "Masz prawo do dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia oraz sprzeciwu wobec przetwarzania opartego na uzasadnionym interesie. Wiele z tych praw wykonasz samodzielnie w Serwisie: możesz pobrać swoje dane w pliku (eksport) i usunąć konto. Zgodę możesz w każdej chwili wycofać, co nie wpływa na zgodność z prawem przetwarzania przed wycofaniem. Aby wycofać zgodę na Strava, odłącz aplikację w ustawieniach Strava. W innych sprawach napisz na [adres e-mail]. Masz też prawo złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).",
      ],
    },
    {
      h: "6. Zautomatyzowane decyzje i profilowanie",
      p: ["Nie podejmujemy wobec Ciebie decyzji wyłącznie w sposób zautomatyzowany ani nie profilujemy użytkowników."],
    },
    {
      h: "7. Pliki cookie i pamięć przeglądarki",
      p: [
        "Serwis używa wyłącznie niezbędnych mechanizmów przeglądarki: sesji logowania oraz drobnych ustawień (np. czas ostatniej synchronizacji Strava, lista pominiętych aktywności). Nie używamy plików cookie reklamowych ani analitycznych.",
      ],
    },
    {
      h: "8. Bezpieczeństwo",
      p: [
        "Dostęp do danych jest ograniczony regułami bazy danych (każdy użytkownik widzi swoje dane, a trener tylko dane połączonych z nim zawodników). Połączenia są szyfrowane (HTTPS). Hasła nie są dostępne dla Administratora.",
      ],
    },
    {
      h: "9. Zmiany polityki",
      p: ["O istotnych zmianach poinformujemy w Serwisie. Aktualna wersja jest zawsze dostępna pod adresem /prywatnosc."],
    },
  ],
};
