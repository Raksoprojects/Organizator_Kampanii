# Kroniki Starego Świata

Prywatny organizator dla Mistrza Gry. Program działa na Windowsie i podaje ten sam stan kampanii przeglądarce na komputerze oraz telefonie w sieci lokalnej. GitHub przechowuje kod programu. Baza, pliki, kopie i dane logowania pozostają w katalogu `data`.

## Uruchomienie

**Chcesz wypróbować interfejs bez konta?** Po instalacji Node.js uruchom `Demo.cmd` lub po `npm ci` wpisz `npm run demo`. [Dzwony nad Graufeld](http://127.0.0.1:4312) zawierają 30 przykładowych kart. Spróbuj zaplanować sesję 4 albo otwórz powiązania wątku „Czwarty dzwon”. Demo działa na tym komputerze w oddzielnej pamięci i traci zmiany po zatrzymaniu procesu. Nie wpisuj tam prawdziwych danych graczy ani haseł.

Zainstaluj Node.js 24 lub nowszy. Uruchom `Uruchom.cmd` dwuklikiem. Skrypt w razie potrzeby pobiera zależności i otwiera [Kroniki](http://127.0.0.1:4310). Podczas pracy pozostaw okno serwera otwarte. Przy pierwszym uruchomieniu utwórz na komputerze konto MG, wybierając login i hasło o długości co najmniej 10 znaków. Zachowaj je w bezpiecznym miejscu. Nie ma resetowania hasła MG przez e-mail.

Możesz też użyć terminala w katalogu programu.

```powershell
npm ci
npm start
```

Polecenie `npm start -- --local` uruchamia serwer wyłącznie na komputerze. Skrót `Ctrl+C` zatrzymuje proces w terminalu. Uruchom tylko jedną instancję programu na danej bazie.

Zapisz otwarte wpisy przed zatrzymaniem programu. `Zatrzymaj.cmd` kończy oba lokalne serwery uruchomione standardowymi skryptami, w tym procesy działające w tle.

## Codzienna praca

1. **Świat i kampanie.** Kliknij nazwę pod logo, aby utworzyć kampanię, zmienić jej nazwę, przenieść ją do archiwum lub przywrócić. Wpisy utworzone we wspólnym świecie są widoczne w każdej kampanii. Pierwsza zmiana takiej karty w kampanii tworzy jej lokalną wersję wraz z treścią. Możesz potem przywrócić wersję świata. Karty utworzone w kampanii pozostają w niej.
2. **Pulpit.** W aktywnych wątkach zapisuj następny krok. Przypnij wpis potrzebny przy stole. „Zaplanuj sesję” pozwala zebrać sceny i wątki oraz otworzyć szkic w edytorze. Zapisany plan możesz uzupełnić po grze i oznaczyć jako rozegrany.
3. **Konsekwencje.** Na karcie wątku lub wydarzenia dodaj konsekwencję. Powstanie oddzielny wpis powiązany z przyczyną. Po rozegraniu zmień jego status na „rozstrzygnięta”.
4. **Oś czasu.** Domyślna „Historia świata” zbiera potwierdzone wydarzenia, także te sprzed gry lub spoza wiedzy drużyny. „Kronika” zawiera rozegrane sesje. „Sugerowany przebieg” i „Plany sesji” służą do przygotowań. Konsekwencje mają osobny widok. Tag `tło-mg` dodaje nad osią skrót do karty tła.
5. **Biblioteka.** `Ctrl+K` lub `Ctrl+O` wyszukuje m.in. nazwy, aliasy, tagi i tekst bez konieczności wpisywania polskich znaków. W edytorze `Ctrl+K` wstawia link, a `Ctrl+S` zapisuje. Możesz używać składni `[[Nazwa|etykieta]]` i tabel Markdown. „Brakujące linki” pomaga znaleźć cele wymagające doprecyzowania.
6. **Mapa powiązań.** Otwórz ją z karty. Ustaw środek, filtruj sąsiadów, dodawaj ręczne relacje, przesuwaj węzły i zapisz układ. Powiązania wynikające z treści zmienisz, edytując link w notatce.
7. **Kosz.** Usunięty wpis można przywrócić. Kopie już przekazane graczom są niezależne od oryginału.

## Plan, kronika i wiedza drużyny

Z karty sesji lub wydarzenia przejdź wprost do jej miejsca przez „Pokaż na osi”. Na kartach postaci, miejsc, sesji i innych wpisów połączonych z wydarzeniami skorzystaj z „Osi powiązanych wydarzeń”. Zobaczysz wpisy z bezpośrednimi odsyłaczami w obu kierunkach. Zakładki oddzielają historię od propozycji. Nowy fakt utworzony w tym widoku od razu zyska powiązanie z wybraną kartą.

Kliknij epokę, rozdział lub znacznik na miniaturze osi. Podczas przewijania podgląd śledzi bieżący wpis i jego powiązania. „Do końca” prowadzi do ostatniego widocznego wpisu. W historii możesz filtrować wydarzenia według epok, torów tematycznych, ważności oraz pewności datowania.

Wyczyść filtry, wybierz kolejność ręczną i kliknij „Wstaw” pomiędzy scenami, by przenieść istniejący wpis lub utworzyć nowy. W edytorze automatyczne umieszczanie rozpoznaje m.in. `1200 przed KI`, `ok. 2300 KI`, `2523-08-03` i `3 Czasu Zbiorów 2523`. Dla czasu względnego możesz wpisać opis, zaznaczyć przybliżenie i podać pomocniczy rok porządkowy. Propozycję bez daty przypisz do rozdziału, np. wpisz `7` dla rozdziału VII. Data sama nie potwierdza wydarzenia.

W „Sugerowanym przebiegu” zaznacz jedną lub więcej scen i wybierz „Przenieś do historii”. Możesz podać wspólną datę, wskazać rozegraną sesję oraz miejsce na osi. „Cofnij do propozycji” przywraca wcześniejszą datę planu i usuwa automatycznie dodane powiązanie z sesją. Ręczne powiązania i wiedza graczy pozostają zachowane.

Jeśli z planu wydarzyła się tylko część, otwórz scenę i wybierz „Zapisz osobny fakt”. W historii świata powstanie powiązany wpis. Treść, data i wiedza graczy pozostaną do uzupełnienia. Pierwotna propozycja będzie nadal dostępna.

Pulpit pozwala wrócić do planu najbliższej sesji. Akcja „Podsumuj sesję” zachowuje plan, zapisuje relację z gry i osobną notatkę MG. Pozostałe propozycje zachowują status. W „Przeglądzie MG” i na kartach BN znajdziesz linki z sekcji `## Na sesji — co gracze widzieli` oraz z pozostałych części rozegranych sesji. Sam odnośnik może oznaczać pogłoskę. Wiedzę graczy wpisujesz osobno.

## Ekran MG

Wybierz „Ekran MG” w menu kampanii. Wrócisz do najbliższego planu albo do szkicu następnej sesji. Z listy u góry możesz wybrać inny plan lub nowy szkic. Przycisk „Prowadź sesję” na karcie otwiera plan tej sesji.

1. Wpisz cel i datę w świecie. „Dodaj materiały” pozwala wyszukać sceny, postacie, wątki, miejsca i inne karty. Kliknij tytuł karty, by podejrzeć jej treść i powiązania. Strzałkami zmienisz kolejność. Odhaczenie na liście pomaga śledzić postępy i pozostawia wydarzenie w propozycjach.
2. „Utwórz plan” zapisuje szkic jako planowaną sesję. Możesz też zacząć od osi czasu, zaznaczyć wpisy i wybrać „Nowy plan”. Sekrety i karty oznaczone „Tylko MG” zostają w powiązaniach. Ich tytuły i opisy są pomijane przy tworzeniu treści planu.
3. Podczas gry zapisuj przebieg w polu „Co gracze widzieli”, a własne ustalenia w „Za kulisami”. Zakładka „Walka” przechowuje kolejkę inicjatywy, punkty życia i bieżącą rundę. „Kości” porównują k100 z progiem albo sumują rzuty. Ostatnie 20 wyników jest dostępnych tylko do czasu przeładowania widoku.
4. Wybierz „Podsumuj”. Wskaż tylko te sceny, które wydarzyły się w całości. Możesz podać im wspólną datę lub wyczyścić pole, by zachować daty scen. „Zapisz jako rozegraną” przenosi sesję do kroniki i wybrane wydarzenia do historii. Prywatne ustalenia trafiają do pola MG. Publikacja dla graczy wymaga osobnego działania.

Żeby uzupełnić istniejący plan, zaznacz wydarzenia na osi i kliknij „Na ekran MG”. Tak samo dodasz pojedynczy wpis z jego karty. Wybierz plan lub szkic kolejnej sesji. „Dodaj” pozwala kontynuować przeglądanie, a „Dodaj i otwórz” przenosi do przygotowań. Wcześniej dodane materiały pozostaną na swoich miejscach.

Szkice zapisują się automatycznie na serwerze domowym, osobno dla każdej kampanii i sesji. Poczekaj na „Szkic zapisany” przed zamknięciem karty. Przy równoczesnej edycji na dwóch urządzeniach wybierz „Porównaj wersje” i sprawdź różnice przed zastąpieniem jednej z nich.

## Szybkie karty i mapy

Przycisk z notesem obok wyszukiwarki otwiera krótką kartę z opisem, wyglądem i ilustracją. Pełny edytor pozwala dodać galerię, rozwój, notatki MG oraz sekrety z warunkami odblokowania. Obrazy w formacie JPG, PNG, GIF lub WebP mogą mieć do 8 MiB każdy. Wpis typu „Mapa” z ilustracją udostępnia atlas z powiększaniem, przełączaniem plansz oraz pinezkami prowadzącymi do kart.

Wszystkie wpisy są prywatne. Odblokowanie sekretu pozostawia decyzję o udostępnieniu MG. Opcja „Zablokuj udostępnianie z tej karty” wyłącza tworzenie nowych udostępnień dla danej karty. Wcześniejsze kopie możesz wycofać w panelu graczy.

## Telefon i konta graczy

Otwórz na komputerze **Gracze i dostęp**. Wybierz kod QR karty sieciowej używanej w domu i zeskanuj go telefonem podłączonym do tego samego Wi-Fi. Komputer i program muszą pozostać włączone. Serwer używa portu TCP 4311 oraz lokalnego certyfikatu HTTPS. Telefon może zgłosić nieznanego wystawcę. Przed podaniem hasła sprawdź adres i porównaj odcisk SHA-256 certyfikatu z wartością na ekranie MG. Jeżeli nie da się potwierdzić zgodności, przerwij logowanie. Zmiana adresu IP komputera może spowodować wygenerowanie nowego certyfikatu.

Korzystaj wyłącznie z zaufanej sieci domowej. Program nasłuchuje na prywatnych adresach IPv4 komputera, także niektórych kart wirtualnych. Zapora lub izolacja urządzeń Wi-Fi może blokować dostęp. Program nie konfiguruje zapory, routera ani publicznego tunelu.

Na telefonie użyj własnego konta MG. Otwarte widoki sprawdzają zmiany co 15 sekund, poza czasem edycji. Konflikt wersji wstrzymuje zapis. Zachowaj tekst z edytora przed odświeżeniem.

Dla każdego gracza utwórz oddzielne konto. Zaznacz jawny fragment na karcie, wybierz „Udostępnij fragment”, sprawdź podgląd i wskaż odbiorców. Materiał jest kopią zwykłego tekstu. Serwer nie wysyła graczom oryginalnej karty, metadanych ani grafu. Zmiany na karcie nie aktualizują przekazanych kopii. Panel „Gracze i dostęp” pozwala cofnąć dostęp lub zmienić hasło gracza. Cofnięcie nie usuwa tekstu, który ktoś wcześniej skopiował.

## Import Obsidiana

```powershell
npm run import -- "D:\Sciezka\Do\Skarbca"
```

Importer odczytuje skarbiec i zapisuje lokalną kopię w kampanii „Tysiąc Tronów”. Zachowuje Markdown, oryginalne nagłówki, aliasy, szablony i obsługiwane załączniki. Podział na typy i odczyt kolejności scen korzystają z układu folderów tej kampanii. Ukryte katalogi, skrypty i dowiązania są pomijane. Raport znajdziesz w `data/import.json`. Oryginały pozostają bez zmian.

Ponowne uruchomienie dodaje nowe ścieżki. Dopisz `--refresh` po ścieżce, aby odświeżyć również wpisy, których nie zmieniono w aplikacji. Usunięcia i zmiany nazw w Obsidianie nie usuwają poprzednich kopii. To import w jedną stronę. Powtarzalne zapytania Dataview są odwzorowane przez widoki aplikacji. DataviewJS, Mermaid i nierozpoznane zapytania pozostają dostępne jako tekst źródłowy.

## Kopie i odtwarzanie

Polecenie `npm run backup` tworzy podkatalog w `data/backups` zawierający spójną kopię SQLite oraz katalog `files`. Kopia zawiera prywatne materiały i konta. Chroń ją tak samo jak bazę. Kopia na tym samym dysku nie zabezpiecza przed awarią dysku.

Aby odtworzyć bazę, zatrzymaj program, zachowaj bieżący katalog `data` pod inną nazwą i w nowym katalogu `data` umieść z wybranej kopii plik `kroniki.sqlite` i cały katalog `files`. Serwer utworzy nowy certyfikat przy uruchomieniu. Przywrócony zostanie stan kont i dostępów z dnia wykonania kopii.

## Testy

Po `npm ci` uruchom `npm test`. Testy korzystają z fikcyjnych danych, przejściowych plików w `.tmp` i serwera HTTP na pętli zwrotnej. Polecenie `node scripts/benchmark.mjs` wymaga lokalnej kampanii po imporcie. Mierzy pracę serwera na jej kopii w pamięci, bez renderowania w przeglądarce. Nie wysyła wyników ani treści poza komputer.
