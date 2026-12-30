# Kroniki Starego Świata

Organizator kampanii RPG dla Mistrza Gry. Przed sesją zbierasz tropy i sceny, przy stole prowadzisz walkę i notujesz decyzje drużyny, a po grze wybierasz, co trafi do historii świata.

**[Windows](#windows) · [Telefon](#telefon) · [Demo](#demo) · [Ustalenia MG](#ustalenia-mg) · [Rody i frakcje](#rody-i-frakcje) · [Tablice fabuły](#tablice-fabuły) · [Oś czasu](#oś-czasu) · [Kalendarz imperialny](#kalendarz-imperialny) · [Ekran MG](#ekran-mg) · [Atlas](#atlas) · [Rozwiązywanie problemów](#rozwiązywanie-problemów)**

![Pulpit kampanii Dzwony nad Graufeld z aktywnymi wątkami, propozycjami scen i przejściem do planu sesji](docs/screenshots/pulpit.jpg)

Na zrzutach widać fikcyjną kampanię **Dzwony nad Graufeld**. Własne kampanie, ilustracje i konta przechowujesz w folderze `data` na komputerze. Telefon łączy się z tym samym serwerem przez domową sieć. Do gry nie potrzebujesz konta GitHub ani hostingu.

## Windows

1. Zainstaluj [Node.js dla Windows](https://nodejs.org/en/download) w wersji **24 lub nowszej**, razem z npm. Najprościej wybrać instalator `.msi` wydania LTS.
2. [Pobierz Kroniki jako ZIP](https://github.com/Raksoprojects/Organizator_Kampanii/archive/refs/heads/main.zip) i **rozpakuj całość** do folderu, w którym możesz zapisywać pliki. Otwórz folder zawierający `Uruchom.cmd` i `package.json`.
3. Kliknij dwukrotnie **`Uruchom.cmd`**. Przy pierwszym starcie skrypt pobierze pakiety z internetu. Zostaw okno serwera otwarte. Jeśli przeglądarka nie otworzy się sama, przejdź na komputerze do [http://127.0.0.1:4310](http://127.0.0.1:4310).
4. **Załóż konto MG na tym komputerze.** Wpisz login (2–48 znaków) i dwukrotnie hasło (10–256 znaków). Zapisz je w bezpiecznym miejscu. Aplikacja nie wysyła linków do odzyskiwania hasła.
5. Pod logo kliknij **Wspólny świat**. W polu **Nowa kampania** podaj nazwę i wybierz **Utwórz kampanię**. Kliknij **Dodaj wpis**, wybierz typ i zapisz pierwszą kartę.

Przy następnym uruchomieniu wystarczy ten sam plik `Uruchom.cmd`. Przed zamknięciem serwera zapisz otwarte wpisy i poczekaj na zapis szkicu MG. **`Zatrzymaj.cmd`** zatrzymuje standardowo uruchomione Kroniki i demo, także w tle. Zamknięcie samej karty przeglądarki pozostawia serwer włączony.

<details>
<summary>Uruchamianie w PowerShell i tryb tylko na komputerze</summary>

Poniższe polecenie instaluje pakiety przy pierwszym uruchomieniu lub po aktualizacji. Wykonaj je w folderze z `package.json`.

```powershell
npm.cmd ci --omit=dev
```

Wybierz **jedno** polecenie startowe.

| Tryb | Polecenie | Gdzie otworzyć |
| --- | --- | --- |
| Komputer i domowe Wi-Fi | `npm.cmd start` | Na komputerze `http://127.0.0.1:4310`, na telefonie adres z kodu QR |
| Tylko komputer | `npm.cmd start -- --local` | `http://127.0.0.1:4310` |
| Osobna baza demonstracyjna | `npm.cmd run demo` | `http://127.0.0.1:4312` |

Zatrzymaj proces przez `Ctrl+C` w jego terminalu. Przed zmianą trybu zakończ poprzedni proces. Nie uruchamiaj dwóch serwerów na tej samej bazie.

</details>

## Telefon

Telefon potrzebuje tylko przeglądarki. **Komputer musi działać, pozostać wybudzony i mieć uruchomione Kroniki.** Oba urządzenia powinny być w tej samej zaufanej sieci domowej. Komputer może być połączony z routerem kablem.

1. Na komputerze uruchom `Uruchom.cmd` i zaloguj się jako MG. W menu wybierz **Gracze i dostęp → Telefon i Wi-Fi**.
2. Rozwiń nazwę odpowiedniej karty sieciowej, np. **Ethernet** lub **Wi-Fi**. Zeskanuj kod QR aparatem telefonu albo użyj **Kopiuj adres**. Adres zaczyna się od `https://` i domyślnie kończy się na `:4311`. Na telefonie `127.0.0.1` wskazuje sam telefon.
3. **Przed wpisaniem hasła sprawdź adres i certyfikat.** Kroniki generują lokalny certyfikat HTTPS, więc przeglądarka może ostrzec o nieznanym wystawcy. W szczegółach certyfikatu na telefonie porównaj cały odcisk SHA-256 z odciskiem pod kodem QR na komputerze. Jeżeli wartości się różnią albo nie możesz ich sprawdzić, przerwij logowanie i użyj wersji na komputerze.
4. Zaloguj się na telefonie **tym samym kontem MG**. Otwórz menu ☰, wybierz tę samą kampanię i przejdź do **Ekranu MG**.
5. **Sprawdź synchronizację.** Na komputerze wpisz cel sesji i poczekaj na „Szkic zapisany”. Na telefonie pozostaw otwarty ten sam szkic bez edycji. Aplikacja sprawdza aktualizacje co 15 sekund. W razie konfliktu wybierz **Porównaj wersje** przed zastąpieniem szkicu.

<p align="center">
  <img src="docs/screenshots/telefon.jpg" width="300" alt="Notatki z gry i oddzielne zapiski MG na telefonie">
  <img src="docs/screenshots/walka.jpg" width="300" alt="Walka na telefonie z aktywną turą Marty, inicjatywą i punktami życia">
</p>

Serwer nasłuchuje na prywatnych adresach IPv4 komputera, również na niektórych kartach wirtualnych lub VPN. Wybór kodu QR wskazuje adres dla telefonu, pozostawiając pozostałe interfejsy aktywne. Do pracy poza zaufaną siecią użyj na komputerze trybu `--local`. Aplikacja nie tworzy publicznego tunelu i nie zmienia ustawień zapory ani routera.

## Demo

Po zainstalowaniu Node.js i rozpakowaniu projektu uruchom **`Demo.cmd`**. Otwórz na komputerze [Dzwony nad Graufeld](http://127.0.0.1:4312). Demo loguje automatycznie jako MG i działa wyłącznie na komputerze.

Na początek otwórz **Czwarty dzwon → Powiązania**, a potem na osi wybierz **Sugerowany przebieg**. Zaznacz „Głos spod lodu” i „Sąd na targu”. Kliknij **Na ekran MG → Dodaj i otwórz**, aby przygotować sesję 4. Możesz swobodnie zmieniać ten przykład.

Po zatrzymaniu demo wpisy znikają. Przesłane obrazy mogą pozostać w `.tmp/demo/files`. Używaj wyłącznie fikcyjnych danych i przykładowych ilustracji.

## Świat i kampanie

Kliknij nazwę pod logo, by przełączyć kampanię, zmienić jej nazwę, zarchiwizować ją lub przywrócić. W **Wspólnym świecie** możesz przygotować np. miasto z jego historią i mieszkańcami. Wpisy świata są widoczne w każdej kampanii. Pierwsza edycja takiego wpisu w kampanii tworzy jej lokalną wersję. Na karcie możesz potem przywrócić wersję świata.

Na **Pulpicie** sprawdzisz ostatnią sesję, aktywne wątki, przypięte materiały i decyzje do podjęcia. Przy wątku uzupełnij „Następny krok”, żeby widzieć go od razu na liście. Opcja „Zaplanuj sesję” otwiera wybór scen i materiałów. Usunięty wpis możesz przywrócić w **Koszu**.

## Ustalenia MG

Komu Elsa powierzy klucz do wieży? Uruchom `Demo.cmd` i otwórz [ustalenia w Graufeld](http://127.0.0.1:4312/#graufeld/decisions/). Wybierz **Odpowiedz** przy pytaniu P01. Zapisz odpowiedź przyciskiem **Zapisz** lub skrótem **Ctrl+S**. Licznik w spisie treści zmieni się z 1/2 na 2/2. Na telefonie rozwiń spis, aby przejść od razu do wybranego pytania.

![Ustalenia MG w Graufeld. Otwarte pytanie o klucz i zapisana odpowiedź dotycząca nocnej wachty](docs/screenshots/ustalenia.jpg)

- **Dodaj pytanie** nadaje kolejny numer. W kontekście warto podać sesję, źródło rozbieżności oraz to, co usłyszeli bohaterowie.
- **Dodaj ustalenie** zapisuje rozstrzygnięcie, do którego chcesz wracać. Dokument widzi wyłącznie MG. Zapis nie zmienia automatycznie relacji, osi czasu ani wiedzy graczy.
- **Edytuj Markdown** otwiera cały dokument. Każda kampania i wspólny świat mają własny plik `data/ustalenia/<identyfikator>.md`. Możesz go też edytować jako tekst UTF-8. Aby zachować przycisk odpowiedzi, zostaw nagłówek w formacie `### P01 · Klucz do wieży` i osobny wiersz `**Odpowiedź MG**`. Odpowiedź wpisz poniżej, przed następnym nagłówkiem.

Otwarty widok sprawdza zmiany co 15 sekund, kiedy okno edycji jest zamknięte. Jeśli ktoś zapisał ten sam dokument na drugim urządzeniu, porównaj wersje i przenieś zmiany do nowszej. Przy zapisie przez aplikację poprzednia wersja trafia do `data/ustalenia/historia`. Zmiany w demonstracyjnym Graufeld pozostają w pamięci do restartu demo.

## Rody i frakcje

Jak Elsa Krell jest związana z dowódczynią Nocnej Warty? Uruchom `Demo.cmd` i otwórz [drzewo Krellów](http://127.0.0.1:4312/#graufeld/relations/family%3Aelsa). Pod diagramem kliknij **Znajdź połączenie** i wybierz **Lotte Voss**. Zobaczysz najkrótszą drogę przez Bractwo Przewoźników i jego sojusz z Wartą. Kliknięcie dowolnej karty na tej drodze otwiera jej opis.

![Trzy pokolenia Krellów w Graufeld. Przy Elsie widać rodziców, brata i przynależność do Bractwa Przewoźników](docs/screenshots/rody.jpg)

**Pierwsza relacja w Twojej kampanii**

1. Utwórz lub wybierz dwie karty z biblioteki. Wejdź w **Rody i frakcje** z menu albo otwórz diagram bezpośrednio z karty postaci lub frakcji.
2. Kliknij **Dodaj relację**. Ustaw rodzaj więzi i wyszukaj obie karty po nazwie lub aliasie. Przy rodzicielstwie sprawdź, kto jest rodzicem, a kto dzieckiem. W razie potrzeby kliknij **Odwróć kierunek**.
3. Dopisz, co łączy te osoby i co ukrywają, po czym kliknij **Zapisz**. Diagramy i notatki o relacjach widzi tylko MG. Udostępnienie fragmentu karty graczowi nie udostępnia jej relacji.
4. Kliknij kartę na diagramie, aby sprawdzić jej najbliższe więzi. Ponowne kliknięcie otwiera podgląd. Kliknij linię lub ołówek przy konkretnej więzi, aby ją edytować. **Rejestr** pozwala przeszukać wszystkie relacje, również ukryte i powiązane z kartą w koszu.

| Widok | Co można zaznaczyć |
| --- | --- |
| Drzewo rodzinne | Rodzice, dzieci, adopcja, partnerstwo, rodzeństwo i dalsze pokrewieństwo |
| Hierarchia | Podległe frakcje, ich przywódcy i członkowie |
| [Dyplomacja w Graufeld](http://127.0.0.1:4312/#graufeld/relations/diplomacy%3Abractwo) | Sojusz, handel, rywalizacja i wrogość między frakcjami |
| [Kontakty Elsy](http://127.0.0.1:4312/#graufeld/relations/contacts%3Aelsa) | Kontakt, nauka, patronat, opieka, służba, zlecenie lub praca, dług, ocalenie, pomoc, konflikt, napaść, uraza i objawienie |

![Dyplomacja w Graufeld. Kolory i wzory linii rozróżniają cztery rodzaje stosunków między frakcjami](docs/screenshots/dyplomacja.jpg)

W zakładce **Kontakty** wybierz **Rodzaj kontaktu → Dług**. Na diagramie Elsy zostanie Berta. W panelu obok zobaczysz, że Berta jest wierzycielem. Rozwiń **Notatka MG**, żeby sprawdzić, co Elsa obiecała babce. Kliknij imię Berty, aby zobaczyć relację z jej strony.

![Pięć kontaktów Elsy. Kolory rozróżniają naukę u Idy, zlecenie Bractwa, dług, pomoc i konflikt](docs/screenshots/kontakty.jpg)

**Przy stole.** Przesuwaj tło palcem lub myszą. Przybliżaj gestem dwóch palców, kółkiem myszy albo przyciskami **+** i **−**. Wybierz **Bezpośrednie**, żeby skupić się na jednej osobie. W kontaktach strzałki nad diagramem przełączają grupy po sześć kart na komputerze lub cztery na telefonie. Kilka relacji z tą samą osobą zawsze zobaczysz razem. Widok **Cała sieć** pokazuje do 50 najbliższych kart w wybranym trybie. W dużym rodzie zmień punkt początkowy przez **Znajdź postać**. Wyszukiwanie połączeń obejmuje wszystkie cztery widoki, także karty spoza bieżącej grupy.

**Przygotowanie sesji.** Kliknij **Na ekran MG**, aby zebrać widoczne karty w planie sesji. Przez **Na tablicę → Nowa tablica** skopiujesz układ z opcjonalnymi podpisami strzałek. Notatki o więziach pozostaną w rejestrze. Kopię możesz swobodnie przebudować. Do istniejącej tablicy trafią tylko brakujące karty.

**Świat i kampania.** Relacja utworzona we wspólnym świecie jest widoczna we wszystkich kampaniach. Możesz ją lokalnie zmienić lub ukryć. W **Rejestrze** wybierz **Przywróć wersję świata**, aby wrócić do aktualnej więzi ze świata. Przywrócenie usuwa lokalną wersję wraz z jej notatką. Zwykłe linki z Obsidiana pozostają na mapie powiązań. Tylko MG decyduje, które więzi istnieją w fabule.

## Tablice fabuły

Kto sprzedał trumny i dlaczego bije zatopiony dzwon? Po uruchomieniu `Demo.cmd` przejdź do [Tablic fabuły w Graufeld](http://127.0.0.1:4312/#graufeld/boards/) i otwórz **Kto ciągnie za linę?**. Wybierz **Pełny ekran** w prawym górnym rogu. Zacznij od księgi i podążaj za strzałkami.

![Przykładowe śledztwo na pełnym ekranie. Połączenia między bohaterami, księgą przepraw, faktem z osi czasu i notatkami MG](docs/screenshots/tablice.jpg)

1. W swojej kampanii wybierz **Tablice fabuły → Nowa tablica** albo otwórz wpis i kliknij **Na tablicę**. Tablice wspólnego świata i poszczególnych kampanii mają oddzielne listy. Widzi je wyłącznie MG.
2. Przez **Karty** wybierz kilka wpisów naraz. Możesz przełączać grupy między historią świata i sugerowanym przebiegiem, zachowując zaznaczenie. Użyj **Notatki** do zapisania hipotezy lub dodaj **Obraz** z urządzenia. **Dopisek MG** i kolor karty dotyczą tylko tej tablicy.
3. Przeciągnij karty. Kliknij **Połącz**, wskaż początek i koniec strzałki, wpisz np. „szantażuje” i zapisz. Aby zmienić opis lub kierunek, wybierz strzałkę i kliknij **Edytuj**. Usunięcie elementu z tablicy usuwa jego strzałki, a wpis w bibliotece pozostaje. W bieżącym widoku możesz cofnąć do 30 zmian klawiszami `Ctrl+Z` i ponowić je przez `Ctrl+Y`.
4. Przesuwaj tło palcem lub myszą. Przybliżaj dwoma palcami, kółkiem myszy albo przyciskami **+** i **−**. Na mocno pomniejszonej tablicy dotknij karty, by ją powiększyć. Lupa na pasku tablicy wyszukuje także w dopiskach. **Dopasuj do okna** pokazuje cały układ.
5. Zaznacz wydarzenie i wybierz **Oś czasu**, aby zobaczyć jego miejsce w historii lub w propozycjach. **Na ekran MG** w dolnym pasku dodaje wybraną kartę do planu sesji. Ten sam przycisk w górnym pasku zbiera wszystkie dostępne materiały z tablicy, pomijając prywatne dopiski, luźne notatki i obrazy.

**Z osi czasu prosto na tablicę.** Zaznacz kilka wydarzeń i wybierz **Na tablicę**. Przy tworzeniu nowej zaznacz **Połącz strzałkami w kolejności z osi**, żeby rozrysować sekwencję według wybranego sortowania. Na istniejącej tablicy pojawią się tylko brakujące karty. Samodzielnie ustalisz, do czego je podłączyć.

**Strzałki i hipotezy nie potwierdzają wydarzeń ani nie zmieniają wiedzy graczy.** Przygotuj inny wariant śledztwa przez **Zapisz kopię**. Kopia zachowuje układ i odwołania do tych samych kart biblioteki.

Zmiany zapisują się automatycznie. Przed przejściem na telefon poczekaj na **Zapisano**. Otwarta tablica sprawdza aktualizacje co 15 sekund. Jeżeli oba urządzenia zmieniły ten sam układ, użyj **Zapisz kopię** przy komunikacie o konflikcie, aby zachować obie wersje. Na jednej tablicy zmieścisz 200 elementów i 500 połączeń. Niepotrzebną tablicę możesz zarchiwizować i później przywrócić z listy.

## Oś czasu

| Widok | Co tu zapisać |
| --- | --- |
| **Historia świata** | Wydarzenia, które rzeczywiście zaszły, również przed rozpoczęciem kampanii lub poza wiedzą drużyny |
| **Kronika** | Rozegrane sesje w kolejności spotkań |
| **Sugerowany przebieg** | Prawdopodobne sceny i możliwe warianty |
| **Plany sesji** | Przygotowania do kolejnych spotkań |

![Oś czasu Graufeld z trzema epokami, linią wydarzeń, filtrami i podglądem powiązanych kart](docs/screenshots/os-czasu.jpg)

**Nawigacja.** Kliknij epokę, rozdział lub znacznik na miniaturze osi. Podczas przewijania podgląd śledzi bieżący wpis. „Do końca” prowadzi do ostatniego widocznego wpisu. W historii możesz filtrować wydarzenia według epok, torów tematycznych, ważności oraz pewności datowania. Tag `tło-mg` dodaje nad osią skrót do karty tła.

**Zakładka.** W podglądzie kliknij **Zapamiętaj miejsce**. Na telefonie najpierw otwórz podgląd ikoną oka. Przycisk **Wróć do zakładki** w nagłówku przywraca właściwą część osi i odsłania wpis ukryty przez filtry. W każdej kampanii masz jedną zakładkę zapisaną w danej przeglądarce. Możesz ją zastąpić lub usunąć.

Z karty sesji lub wydarzenia przejdź wprost do jej miejsca przez „Pokaż na osi”. Na kartach postaci, miejsc, sesji i innych wpisów połączonych z wydarzeniami skorzystaj z „Osi powiązanych wydarzeń”. Zobaczysz wpisy z bezpośrednimi odsyłaczami w obu kierunkach. Zakładki oddzielają historię od propozycji. Nowy fakt utworzony w tym widoku od razu zyska powiązanie z wybraną kartą.

Wyczyść filtry, wybierz kolejność ręczną i kliknij „Wstaw” pomiędzy scenami, by przenieść istniejący wpis lub utworzyć nowy. W edytorze automatyczne umieszczanie rozpoznaje m.in. `1200 przed KI`, `ok. 2300 KI`, `2523-08-03` i `3 Czasu Zbiorów 2523`. Dla czasu względnego możesz wpisać opis, zaznaczyć przybliżenie i podać pomocniczy rok porządkowy. Propozycję bez daty przypisz do rozdziału, np. wpisz `7` dla rozdziału VII. Data sama nie potwierdza wydarzenia.

W „Sugerowanym przebiegu” zaznacz jedną lub więcej scen i wybierz „Przenieś do historii”. Możesz podać wspólną datę, wskazać rozegraną sesję oraz miejsce na osi. „Cofnij do propozycji” przywraca wcześniejszą datę planu i usuwa automatycznie dodane powiązanie z sesją. Ręczne powiązania i wiedza graczy pozostają zachowane.

Jeśli z planu wydarzyła się tylko część, otwórz scenę i wybierz „Zapisz osobny fakt”. W historii świata powstanie powiązany wpis. Treść, data i wiedza graczy pozostaną do uzupełnienia. Pierwotna propozycja będzie nadal dostępna.

Pulpit pozwala wrócić do planu najbliższej sesji. Akcja „Podsumuj sesję” zachowuje plan, zapisuje relację z gry i osobną notatkę MG. Pozostałe propozycje zachowują status. W „Przeglądzie MG” i na kartach BN znajdziesz linki z sekcji `## Na sesji — co gracze widzieli` oraz z pozostałych części rozegranych sesji. Sam odnośnik może oznaczać pogłoskę. Wiedzę graczy wpisujesz osobno.

## Kalendarz imperialny

Po uruchomieniu `Demo.cmd` otwórz [kalendarz Graufeld](http://127.0.0.1:4312/#graufeld/calendar/). W miesiącu **Powiedźmie (Nachexen)** wybierz 11 Powiedźmia 2512 KI. W tym dniu zobaczysz rozegraną sesję, dwa potwierdzone wydarzenia i prywatną wskazówkę o kluczu do wieży. Sprawdź też 14, 22 i 30 Powiedźmia. Rozliczenie myta powtarza się co osiem dni.

![Kalendarz Graufeld z fazami Mannslieba, wpisami na 11 Powiedźmia i prywatnym terminem MG](docs/screenshots/kalendarz.jpg)

Nazwy 12 miesięcy, 8 dni tygodnia i 6 świąt pochodzą z polskiego wydania **WFRP 2. ed., „Księga Zbawienia”, s. 140–141**. Przy nazwach polskich widać mniejsze podpisy staroświatowe. Na telefonie nagłówki dni są skrócone. Dotknij wybranej daty, aby zobaczyć pełną nazwę dnia z odpowiednikiem w nawiasie. Kalendarz rozpoznaje też starsze zapisy na kartach i wyświetla je po polsku, zachowując tekst źródłowy.

**Przeglądanie i prowadzenie czasu**

- Kliknij **Wybierz dzień**, wpisz rok i wybierz miesiąc oraz dzień. Święta występują na początku listy dni następnego miesiąca. Kliknięcie daty pozwala przejrzeć wpisy bez przesuwania czasu gry.
- **Ustaw dzień kampanii** zapisuje wybraną datę po potwierdzeniu. Dopóki jej nie ustawisz, widok zaczyna się od końca ostatniej rozegranej sesji z dokładną datą, następnie od ostatniego datowanego faktu, a przy braku obu od 1 Powiedźmia 2512 KI. Flaga nad kalendarzem przywraca ten widok lub prowadzi do zapisanej daty.
- **Następny dzień** przesuwa zapisaną datę o jeden dzień. Zmiana daty nie zatwierdza propozycji, nie kończy sesji i nie zmienia wiedzy graczy. Każda kampania i wspólny świat mają własną datę oraz osobne przypomnienia. Drugi otwarty kalendarz sprawdza aktualizacje co 15 sekund.
- **Historia**, **Propozycje**, **Sesje** i **Przypomnienia** to niezależne filtry. Wybierz wpis, żeby przeczytać kartę, lub ikonę zegara obok tytułu, by przejść na oś czasu. Materiały z danego dnia możesz zebrać na tablicy fabuły albo na ekranie MG.

<p align="center"><img src="docs/screenshots/kalendarz-telefon.jpg" width="300" alt="Miesiąc w widoku telefonu z kolorowymi oznaczeniami wpisów i szczegółami dnia"></p>

**Wydarzenie czy przypomnienie?**

Wybierz **Zaplanuj wydarzenie**, gdy chcesz rozpocząć nową kartę propozycji z datą. Na karcie wpisu możesz użyć przycisku obok „Data w świecie” albo wpisać własny opis. Zakres w obrębie miesiąca, np. `3–5 Powiedźmia 2512 KI`, pokazuje wpis we wszystkich trzech dniach. W **Bez dnia** znajdziesz aktywne i rozegrane wpisy z datą opisową, samym rokiem lub bez dokładnego dnia. Nie dostają wymyślonej daty.

Użyj **Przypomnienia** do pilnowania terminów MG, np. powrotu patrolu, końca leczenia lub rocznicy. Termin może wystąpić raz, co roku lub co 1–4000 dni. Dzwonek nad kalendarzem otwiera listę wszystkich przypomnień, w tym minionych. Edycja i usunięcie dotyczą całej serii. Przypomnienia są widoczne w aplikacji, bez powiadomień systemowych.

**Rachuba czasu.** Rok ma 400 dni. Sześć świąt nie przesuwa ośmiodniowego tygodnia. Domyślnie 1 Powiedźmia 2512 KI wypada w Dzień Pracy (Wellentag). W ustawieniach kalendarza możesz zmienić początek tygodnia dla własnej kampanii. Fazy Mannslieba są przybliżone w cyklu 25 dni. Z pełni Morrslieba zaznaczamy tylko dwie przewidywalne. Opisy zasad znajdziesz w [The Calendar Explained](https://www.godproductions.org/warhammer/calendarexplained.pdf), [omówieniu kalendarza imperialnego](https://whfb-de.lexicanum.com/wiki/Imperialer_Kalender) i [opisie obu księżyców](https://whfb.lexicanum.com/wiki/Mannslieb_%26_Morrslieb).

## Ekran MG

Wybierz „Ekran MG” w menu kampanii. Wrócisz do najbliższego planu albo do szkicu następnej sesji. Z listy u góry możesz wybrać inny plan lub nowy szkic. Przycisk „Prowadź sesję” na karcie otwiera plan tej sesji. Na telefonie użyj zakładek **Plan**, **Notatki**, **Walka** i **Kości**.

![Ekran MG z listą materiałów, ostatnim wydarzeniem, relacją z gry i zapiskami zza kulis](docs/screenshots/ekran-mg.jpg)

1. Wpisz cel i datę w świecie. „Dodaj materiały” pozwala wyszukać sceny, postacie, wątki, miejsca i inne karty. Kliknij tytuł karty, by podejrzeć jej treść i powiązania. Strzałkami zmienisz kolejność. Odhaczenie na liście pomaga śledzić postępy i pozostawia wydarzenie w propozycjach.
2. „Utwórz plan” zapisuje szkic jako planowaną sesję. Możesz też zacząć od osi czasu, zaznaczyć wpisy i wybrać „Nowy plan”. Sekrety i karty oznaczone „Tylko MG” zostają w powiązaniach. Ich tytuły i opisy są pomijane przy tworzeniu treści planu.
3. Podczas gry zapisuj przebieg w polu „Co gracze widzieli”, a własne ustalenia w „Za kulisami”. Zakładka „Walka” przechowuje kolejkę inicjatywy, punkty życia i bieżącą rundę. „Kości” porównują k100 z progiem albo sumują rzuty. Ostatnie 20 wyników jest dostępnych tylko do czasu przeładowania widoku.
4. Wybierz „Podsumuj”. Wskaż tylko te sceny, które wydarzyły się w całości. Możesz podać im wspólną datę lub wyczyścić pole, by zachować daty scen. „Zapisz jako rozegraną” przenosi sesję do kroniki i wybrane wydarzenia do historii. Prywatne ustalenia trafiają do pola MG. Publikacja dla graczy wymaga osobnego działania.

Żeby uzupełnić istniejący plan, zaznacz wydarzenia na osi i kliknij „Na ekran MG”. Tak samo dodasz pojedynczy wpis z jego karty. Wybierz plan lub szkic kolejnej sesji. „Dodaj” pozwala kontynuować przeglądanie, a „Dodaj i otwórz” przenosi do przygotowań. Wcześniej dodane materiały pozostaną na swoich miejscach.

Szkice zapisują się automatycznie na serwerze domowym, osobno dla każdej kampanii i sesji. Poczekaj na „Szkic zapisany” przed zamknięciem karty. Przy równoczesnej edycji na dwóch urządzeniach wybierz „Porównaj wersje” i sprawdź różnice przed zastąpieniem jednej z nich.

## Atlas

Jak daleko jest z rynku do wieży? Uruchom `Demo.cmd` i otwórz na komputerze [mapę Graufeld](http://127.0.0.1:4312/#graufeld/atlas/mapa-graufeld). Wybierz **Pomiar**, a potem kliknij pinezki **Rynek w Graufeld** i **Wieża przy brodzie**. Odcinek w linii prostej ma **224,7 m**. Aby wytyczyć drogę patrolu, dodaj kolejne punkty, wybierz **Zachowaj jako trasę**, nadaj jej nazwę i wpisz „Patrole” w polu **Warstwa**.

![Graufeld z drużyną przy wieży, zaznaczonym obszarem wewnątrz murów i niebezpiecznym lodem na rzece](docs/screenshots/atlas-obszary.jpg)

**Własna kampania**

1. W menu wybierz **Atlas**. Na początek użyj **Dodaj obraz** lub **Pusta siatka** (32 × 20 pól). Kolejne mapy dodasz przez **Nowa mapa**. Każda ilustracja w galerii mapy ma osobne pinezki, trasy i skalę.
2. Wybierz **Skala** i zaznacz dwa miejsca, między którymi znasz odległość. Podaj długość i jednostkę, np. 3,5 km. Od tej pory Atlas oblicza długości tras na tej planszy.
3. Wybierz **Pinezka**, wskaż punkt i dodaj notatkę MG. W polu **Powiązana karta** wybierz opis miejsca. W polu **Powiązana mapa** wybierz plan jego okolicy. Jeśli nie masz jeszcze planu, dodaj go przez **Atlas → Nowa mapa**, wróć do pinezki i kliknij **Edytuj**. Po kliknięciu punktu możesz wybrać **Otwórz kartę** lub **Otwórz mapę**. Na karcie miejsca znajdziesz też drogę powrotną do pinezki.
4. Wybierz **Trasa** i klikaj kolejne punkty drogi. Ostatni punkt możesz cofnąć przez **Ctrl+Z**. Po zapisaniu kliknij trasę i wybierz **Zmień przebieg**, jeśli drużyna skręciła w inną stronę.
5. Wyłącz zbędne warstwy ikoną oka. Wybierz **Na ekran MG**, aby dołączyć mapę i powiązane materiały z widocznych warstw do planu sesji. Przełączniki warstw zmieniają wyłącznie bieżący widok MG. Gracze otrzymują tylko treści wskazane osobno w [udostępnianiu](#udostępnianie-graczom).

**Gdzie są bohaterowie?** Wybierz **Drużyna**, wskaż pozycję i zapisz znacznik. Możesz też kliknąć pinezkę miejsca i wybrać **Drużyna tutaj**. Następne użycie tej opcji przesuwa znacznik na tej samej planszy i zachowuje notatkę. **Drużyna** przybliża widok do zapisanej pozycji. Jeśli ktoś ruszył na zwiad, dodaj osobną pinezkę z symbolem **Bohater** i połącz z jego kartą. Pozycje na różnych planszach ustalasz osobno.

**Obszary.** Wybierz **Obszar** i zaznacz co najmniej trzy punkty. Po zapisaniu możesz kliknąć w dowolnym miejscu wewnątrz granicy, przeczytać notatkę i otworzyć powiązaną kartę. W **Zmień granice** kliknij numer punktu i wskaż jego nową pozycję. Znak **+** wstawia dodatkowy punkt na boku. Po ustawieniu skali Atlas oblicza powierzchnię.

**Wspólny świat.** Przy pierwszym zapisie zmian wspólnej mapy z poziomu kampanii Atlas prosi o potwierdzenie. Kampania otrzyma własną kopię. Kolejne zmiany oryginału we wspólnym świecie nie pojawią się w niej automatycznie.

**Na telefonie** połącz się z [domowym serwerem](#telefon), otwórz tę samą kampanię i wybierz **☰ → Atlas**. Zmieniaj powiększenie dwoma palcami lub przyciskami **+** i **−**. Dotknij minimapy, żeby przeskoczyć do innego fragmentu. Dotknięcie wartości procentowej ponownie dopasuje całą planszę. Aby sprawdzić synchronizację, zapisz pinezkę na komputerze i pozostaw tę samą mapę otwartą na telefonie. Gdy nie rysujesz ani nie edytujesz mapy, Kroniki sprawdzają zmiany co 15 sekund.

<p align="center">
  <img src="docs/screenshots/atlas-mobilny.jpg" width="300" alt="Widok telefonu z minimapą, opisem wieży i przyciskiem Drużyna tutaj">
</p>

### Kompendium miejsc

Włącz `Demo.cmd` i otwórz [mapę Graufeld](http://127.0.0.1:4312/#graufeld/atlas/mapa-graufeld). Wybierz **Rynek w Graufeld → Kompendium miejsca**. Otworzy się opis miasteczka z odsyłaczami do karty kampanii, dzielnic i materiałów źródłowych. Wybierz **Pokaż na planszy**, żeby wrócić prosto do pinezki.

![Kompendium Graufeld z listą miejsc, źródłami, filtrami i przejściem do mapy](docs/screenshots/kompendium.jpg)

- **Atlas → Kompendium** otwiera spis. Wyszukuj po nazwie, aliasie, typie miejsca lub nazwie nadrzędnej krainy. **Tylko na tej planszy** ogranicza spis do bieżącej mapy. Na dużych mapach legenda pokazuje po 40 pozycji, a wyszukiwarka od razu obejmuje wszystkie.
- **Pokaż okolicę** prowadzi do najbliższego miejsca nadrzędnego oznaczonego na mapie. Na przykład z opisu budynku bez własnej pinezki możesz przejść do miasta. Z jednej karty miejsca możesz też przełączać się między mapami, na których je oznaczono.
- **Umieść na mapie** pozwala wskazać punkt na otwartej planszy, dopisać notatkę i zapisać pinezkę. Jeśli punkt już istnieje, wybierz go i kliknij **Połącz z kompendium**. **Odłącz** usuwa samo powiązanie. Notatka, karta kampanii i mapa szczegółowa zostają.
- Druga wyszukiwarka przegląda materiały wybranego miejsca. Filtry pozwalają znaleźć m.in. postacie, organizacje i przygody. Wpisy podają źródło i dostępne numery stron. Materiały oznaczone jako sekrety i scenariusze są domyślnie zwinięte. Tylko MG ma dostęp do kompendium. Powiązanie ze źródłem nie dopisuje wydarzeń do historii kampanii.

Na telefonie **Spis miejsc** przełącza między kartą a wyszukiwarką. Komputer i telefon korzystają z tego samego indeksu.

<p align="center">
  <img src="docs/screenshots/kompendium-telefon.jpg" width="300" alt="Karta Graufeld na telefonie z przejściem do mapy i spisu miejsc">
</p>

**Własne kompendium.** W folderze Kronik uruchom w PowerShell najpierw podgląd, a po sprawdzeniu liczby miejsc i tekstów drugie polecenie. W razie potrzeby zmień ścieżkę do pliku `index.json` z Kompendium zasad WFRP.

```powershell
node scripts/import-places.mjs "..\Kompedium_zasad_WFRP\public\data\index.json"
node scripts/import-places.mjs "..\Kompedium_zasad_WFRP\public\data\index.json" --apply
```

Importer czyta plik źródłowy i aktualizuje lokalny `data/places.json`. Otwórz ponownie kompendium, żeby zobaczyć zmiany. Indeks zawiera nazwy, hierarchię i materiały, ale nie współrzędne na ilustracjach. Punkty zapisujesz na konkretnych mapach. Do wypróbowania funkcji w demo wystarczy wbudowany spis fikcyjnych miejsc.

### Od planu do przebytej trasy

W świeżo uruchomionym [demo Graufeld](http://127.0.0.1:4312/#graufeld/atlas/mapa-graufeld) wpisz „nocny” w polu **Szukaj na planszy** i kliknij **Nocny kurs do zakola**. Zobaczysz trasę, dystans, notatkę MG i opis powiązanego wydarzenia. **Podgląd** otwiera tę kartę bez opuszczania mapy.

![Planowana trasa nocnej przeprawy z odnośnikiem do wydarzenia i przyciskiem Zakończ podróż](docs/screenshots/atlas-szlak.jpg)

1. Wybierz **Zakończ podróż**. Wskaż koniec trasy, czyli barkę w trzcinach, albo początek, jeśli bohaterowie wrócili. Kliknij **Potwierdź przybycie**.
2. Przebyta trasa ma linię ciągłą. Drużyna pojawia się u celu i zachowuje swoją notatkę. Obie zmiany zapisują się razem na tej planszy. Powiązane wydarzenie pozostaje propozycją, dopóki samodzielnie nie potwierdzisz go na osi czasu.
3. W panelu **Warstwy** wybierz **Przebyte trasy**. Filtr pozostawia na mapie miejsca i obszary. Wróć do **Wszystkie trasy**, żeby zobaczyć również plany i drogi bez oznaczenia.

<p align="center">
  <img src="docs/screenshots/atlas-cel.jpg" width="300" alt="Drużyna u celu na telefonie po zakończeniu nocnej przeprawy">
</p>

**Przygotowanie własnej sesji.** Narysuj trasę lub kliknij istniejącą i wybierz **Edytuj**. Ustaw **Stan trasy** i wybierz **Powiązaną kartę**, np. sesję, wydarzenie lub wątek. Kliknięcie nazwy trasy na tej karcie przenosi do odpowiedniego miejsca na mapie. Ręczna zmiana stanu w edytorze pozostawia drużynę w miejscu. W katalogu Atlasu można wyszukać np. „planowane trasy” albo tytuł sesji.

### Mapy HD

Przy dużym powiększeniu Atlas pobiera z komputera MG tylko widoczne fragmenty obrazu. Na telefonie działa to również w domowym Wi-Fi. Oznaczenie **HD** obok powiększenia informuje, że szczegóły są dostępne. Liczba zamiast pinezki oznacza grupę miejsc. Kliknij ją i wybierz nazwę, żeby przejść do zbliżenia. Przycisk **Drużyna** przybliża okolicę bohaterów, a kliknięcie wartości procentowej pokazuje całą planszę.

<details>
<summary>Jak przygotować własną dużą mapę na Windows</summary>

Umieść oryginalny obraz w `assets`. Dla przykładu poniżej przyjęto plik `assets\mapa.jpg`. W folderze programu uruchom PowerShell i wykonaj pierwsze polecenie jednokrotnie, a drugie dla każdej dużej mapy.

```powershell
npm.cmd install --prefix .tmp/tiles --cache .cache/npm --no-audit --no-fund --save-exact sharp@0.34.5
node scripts/tile-map.mjs assets/mapa.jpg
```

Skrypt zapisze obraz poglądowy w `data/files` i szczegóły w `data/tiles`. Ostatni wiersz wyniku podaje nazwę pliku JPG. Wybierz **Atlas → Nowa mapa → Własny obraz** i wskaż właśnie ten JPG z `data/files`. Nadaj mapie nazwę i wybierz **Utwórz mapę**. Zachowaj obraz bez zmian, bo na podstawie jego zawartości serwer znajduje odpowiednie kafle. Dodaj skalę i pinezki jak na zwykłej mapie. Biblioteka `sharp` jest potrzebna tylko przy przygotowywaniu obrazu.

Duże obrazy wymagają miejsca na dysku. Dla mapy 29 952 × 22 528 px powstało 3486 kafli JPEG o łącznym rozmiarze około 281 MB poza oryginałem. Osobno zachowaj źródłowy obraz. Przy braku kafli Atlas nadal wyświetla obraz poglądowy i zapisane oznaczenia.

</details>

### Plan podróży

W [demonstracyjnym Graufeld](http://127.0.0.1:4312/#graufeld/atlas/mapa-graufeld) wybierz **Podróż** i trasę z Graufeld do Kamiennego Brodu. Droga ma 48 mil, a przejście pieszo w średnich warunkach zajmuje 3–4 dni. W polu **Źródło odległości** zmień drogę na rzekę. Planer pokaże 56 mil i 3 dni barką. Dane w demo są fikcyjne.

![Porównanie odległości i czasu podróży z Graufeld do Kamiennego Brodu](docs/screenshots/atlas-droga.jpg)

- **Pomiar → dwie pinezki → Oblicz podróż** sprawdza nazwy miejsc w lokalnej tabeli. Jeżeli jest kilka wariantów, możesz wybrać drogę, rzekę lub morze. Przy trasie podanej wyłącznie w drugą stronę planer oznacza kierunek źródłowy. Rozbieżności w tabeli mają osobne ostrzeżenia.
- **Szacunek z mapy** korzysta z ustawionej skali. Dwa punkty wyznaczają odcinek prosty. Dodaj punkty na zakrętach, żeby policzyć długość własnej trasy. Możesz również wybrać zapisaną trasę i kliknąć **Oblicz podróż**.
- **Czas** uwzględnia zakres dziennych prędkości i zaokrągla wynik do pełnych dni w górę. Nie uwzględnia postojów. Obsługiwane jednostki to m, km, mi i mi imp. Dla morza dostępny jest tylko dystans.

<details>
<summary>Opcjonalne tabele MG oraz miniatury dużych map na Windows</summary>

Podstawowy Atlas działa bez PDF-ów. Jeśli masz własny egzemplarz `Travel Distances in the Empire.pdf` Jackdaysa (wersja 1.0, 9 stron) i jednostronicową tabelę `predkosci_podrozy_Warhammer_PL.pdf`, umieść je w `assets`. Skrypt jest przygotowany dla tego konkretnego układu dokumentów. Potrzebujesz Pythona 3.12. W PowerShell w katalogu programu wykonaj kolejno

```powershell
py -3.12 -m venv .tmp\pdf
.\.tmp\pdf\Scripts\python.exe -m pip install pdfplumber==0.11.9 pypdf==6.21.4
.\.tmp\pdf\Scripts\python.exe -X utf8 scripts\import-travel.py
```

Importer sprawdza kompletność źródeł przed zapisem `data/travel.json`. Zachowuje wydrukowane dystanse i ostrzega o rozbieżnościach. Nie zastępuje istniejącej, innej tabeli. Po imporcie wystarczy ponownie otworzyć planer. Oryginały w `assets` poza katalogiem przykładowym `demo` oraz dane w `data` są pomijane przez Git.

Po dodaniu dużych ilustracji możesz w PowerShell 7 uruchomić `pwsh.exe -NoProfile -File .\scripts\atlas-previews.ps1`. Okładki trafią do `data/previews`. Widok mapy nadal korzysta z oryginału. Gdy brakuje miniatury, katalog wyświetla oryginalny obraz.

</details>

## Karty, powiązania i mapy

**Biblioteka i edytor.** `Ctrl+K` lub `Ctrl+O` wyszukuje m.in. nazwy, aliasy, tagi i tekst, także bez polskich znaków. W edytorze `Ctrl+K` wstawia link, a `Ctrl+S` zapisuje. Możesz używać składni `[[Nazwa|etykieta]]` i tabel Markdown. Widok „Brakujące linki” pomaga znaleźć cele wymagające doprecyzowania.

![Karta wątku Czwarty dzwon z następnym krokiem, tropami, spisem treści i historią powiązanych wydarzeń](docs/screenshots/karta.jpg)

**Konsekwencje.** Na karcie wątku lub wydarzenia dodaj konsekwencję. Powstanie oddzielny wpis powiązany z przyczyną. Po rozegraniu zmień jego status na „rozstrzygnięta”. Konsekwencje mają własny widok w menu.

**Mapa powiązań.** Na karcie wybierz **Powiązania**. Ustaw środek mapy, filtruj sąsiadów i dodawaj ręczne relacje. Przeciągnij karty, a następnie kliknij **Zapisz układ**. Powiązania wynikające z treści zmienisz, edytując link w notatce.

![Mapa połączeń wątku Czwarty dzwon z frakcją, postacią, księgą i wydarzeniami](docs/screenshots/powiazania.jpg)

**Ilustracje i atlas.** Przycisk z notesem obok wyszukiwarki otwiera krótką kartę z opisem, wyglądem i ilustracją. Pełny edytor pozwala dodać galerię, rozwój, notatki MG oraz sekrety z warunkami odblokowania. Obrazy w formacie JPG, PNG, GIF lub WebP mogą mieć do 8 MiB każdy, a we wpisach typu „Mapa” do 16 MiB. Mapy znajdziesz również w [Atlasie](#atlas).

## Udostępnianie graczom

Wszystkie wpisy są prywatne. Odblokowanie sekretu pozostawia decyzję o udostępnieniu MG. Opcja „Zablokuj udostępnianie z tej karty” wyłącza tworzenie nowych udostępnień dla danej karty. Wcześniejsze kopie możesz wycofać w panelu graczy.

1. W menu **Gracze i dostęp** wybierz **Dodaj gracza**. Utwórz osobne konto dla każdej osoby i prywatnie przekaż jej dane logowania.
2. Na karcie zaznacz jawny fragment i wybierz **Udostępnij fragment**. Wpisz tytuł widoczny dla graczy, sprawdź tekst i zaznacz odbiorców.
3. Kliknij **Pokaż podgląd**. Po sprawdzeniu treści i listy osób wybierz **Udostępnij**.
4. Gracz w tej samej sieci domowej otwiera adres z kodu QR, sprawdza certyfikat i loguje się na **własne konto**. W widoku **Moje materiały** znajdzie przekazane mu fragmenty.

Materiał jest kopią zwykłego tekstu. Serwer nie wysyła graczom oryginalnej karty, metadanych ani grafu. Zmiany na karcie nie aktualizują przekazanych kopii. Panel „Gracze i dostęp” pozwala cofnąć dostęp lub zmienić hasło gracza. Cofnięcie nie usuwa tekstu, który ktoś wcześniej skopiował.

## Rozwiązywanie problemów

| Objaw | Co sprawdzić |
| --- | --- |
| Okno startowe zgłasza brak Node.js lub npm | Po instalacji otwórz nowy PowerShell i sprawdź `node --version` oraz `npm.cmd --version`. Wymagany jest Node.js 24+. |
| Pobieranie pakietów zostało przerwane | Zatrzymaj serwery. W folderze programu uruchom `npm.cmd ci --omit=dev` i ponów start. |
| Strona na komputerze nie odpowiada | Sprawdź komunikat w oknie serwera i otwórz właściwy port. Aplikacja używa `4310`, demo `4312`. |
| Brakuje kodu QR | Tuż po starcie kliknij **Sprawdź ponownie**. Jeśli komputer połączył się z siecią dopiero po uruchomieniu Kronik, zrestartuj serwer. Demo i tryb `--local` działają tylko na komputerze. Zakończ tryb lokalny przez `Ctrl+C` i uruchom `Uruchom.cmd`. |
| Telefon nie ładuje strony | Sprawdź domowe Wi-Fi, adres i port z bieżącego QR, wybudzenie komputera oraz izolację urządzeń w sieci gościnnej. Po zmianie adresu IP uruchom serwer ponownie i zeskanuj nowy kod. |
| Zapora blokuje połączenie | Sprawdź regułę przychodzącą dla `node.exe` na właściwym interfejsie domowym. Ogranicz ją do profilu prywatnego, lokalnego adresu komputera, portu TCP `4311` i urządzeń z domowej podsieci. Po zmianie adresu IP sprawdź też zakres reguły. Zobacz [zalecenia Microsoft dotyczące Zapory systemu Windows](https://support.microsoft.com/pl-pl/windows/security/firewall/risks-of-allowing-apps-through-windows-firewall). Pozostaw zaporę włączoną i nie przekierowuj portów na routerze. |
| Zmienił się certyfikat | Po zmianie adresu IP lub odtworzeniu bazy serwer może wygenerować nowy certyfikat. Przed logowaniem ponownie sprawdź odcisk na komputerze. |
| Na drugim urządzeniu widać poprzedni stan | Sprawdź konto i kampanię. Dokończ zapis i zamknij okno edycji. Przed odświeżeniem zachowaj własne niezapisane zmiany. |

## Aktualizacja

1. Zapisz zmiany na wszystkich urządzeniach, zatrzymaj program i wykonaj `npm.cmd run backup` w folderze starej wersji. Zachowaj kopię również poza tym dyskiem.
2. Przy instalacji z ZIP rozpakuj nową wersję do **osobnego folderu**. Skopiuj do niego cały folder `data` ze starej, zatrzymanej wersji. Zachowaj oryginał do czasu sprawdzenia aktualizacji. Jeśli korzystasz z Git, zamiast rozpakowywać ZIP zaktualizuj czystą gałąź `main` przez `git pull --ff-only`, a następnie wykonaj `npm.cmd ci --omit=dev`.
3. Uruchom `Uruchom.cmd` z aktualnej wersji. Sprawdź kampanie i załączniki. Jeżeli zamiast logowania pojawia się tworzenie konta MG, zatrzymaj program i sprawdź, czy obok `package.json` znajduje się `data/kroniki.sqlite` ze starej wersji.

## Import Obsidiana

```powershell
npm.cmd run import -- "D:\Sciezka\Do\Skarbca"
```

Importer odczytuje skarbiec i zapisuje lokalną kopię w kampanii „Tysiąc Tronów”. Zachowuje Markdown, oryginalne nagłówki, aliasy, szablony i obsługiwane załączniki. Podział na typy i odczyt kolejności scen korzystają z układu folderów tej kampanii. Ukryte katalogi, skrypty i dowiązania są pomijane. Raport znajdziesz w `data/import.json`. Oryginały pozostają bez zmian.

Ponowne uruchomienie dodaje nowe ścieżki. Dopisz `--refresh` po ścieżce, aby odświeżyć również wpisy, których nie zmieniono w aplikacji. Usunięcia i zmiany nazw w Obsidianie nie usuwają poprzednich kopii. To import w jedną stronę. Powtarzalne zapytania Dataview są odwzorowane przez widoki aplikacji. DataviewJS, Mermaid i nierozpoznane zapytania pozostają dostępne jako tekst źródłowy.

## Kopie i odtwarzanie

Polecenie `npm.cmd run backup` tworzy podkatalog w `data/backups` zawierający spójną kopię SQLite, katalog `files` oraz, jeśli istnieją, tabelę `travel.json`, indeks miejsc `places.json` i katalog `ustalenia` z historią dokumentów MG. Kopia zawiera prywatne materiały i konta. Chroń ją tak samo jak bazę. Kopia na tym samym dysku nie zabezpiecza przed awarią dysku.

**Kopia map HD.** Uruchom `npm.cmd run backup -- --hd`, aby zachować także katalog `tiles`. Przy odtwarzaniu przenieś go obok `files`. Zwykła kopia zachowuje obraz poglądowy i wszystkie oznaczenia. Jeśli potrzebujesz ponownie wygenerować szczegóły, użyj tego samego pliku źródłowego i wersji biblioteki opisanej w [instrukcji map HD](#mapy-hd). Katalog `assets` z oryginałami wymaga oddzielnej kopii.

Aby odtworzyć bazę, zatrzymaj program, zachowaj bieżący katalog `data` pod inną nazwą i w nowym katalogu `data` umieść z wybranej kopii plik `kroniki.sqlite`, cały katalog `files` oraz `ustalenia`, `travel.json` i `places.json`, jeśli są w kopii. Serwer utworzy nowy certyfikat przy uruchomieniu. Na telefonie ponownie sprawdź odcisk SHA-256. Przywrócony zostanie stan kont i dostępów z dnia wykonania kopii.

## Testy

W folderze programu uruchom `npm.cmd ci` z zależnościami deweloperskimi, a następnie `npm.cmd test`. Testy korzystają z fikcyjnych danych, przejściowych plików w `.tmp` i serwera HTTP na pętli zwrotnej. Polecenie `node scripts/benchmark.mjs` wymaga lokalnej kampanii po imporcie. Mierzy pracę serwera na jej kopii w pamięci, bez renderowania w przeglądarce. Nie wysyła wyników ani treści poza komputer.
