// Autorska kampania pokazowa. Każde wywołanie tworzy osobny zestaw kart.
export function exampleEntries() {
  const entries = []
  function add(id, kind, title, body, fields = {}) {
    entries.push({
      id, kind, title, path: `${title}.md`, body, meta: {}, aliases: [], tags: [],
      status: '', next: '', date: '', order: 0, related: [], pinned: false, ...fields
    })
  }

  add('dzwon', 'wątek', 'Czwarty dzwon', `## Co słyszała drużyna
Na wieży wiszą trzy dzwony. Wczoraj po północy odezwał się czwarty. Przy każdym uderzeniu spod lodu dobiegał chrzęst wioseł.

[[Elsa Krell]] przysięga, że od tygodnia nikt nie wchodził na górę. Klucz do drzwi ma jednak także [[Bractwo Przewoźników]].

## Tropy
- [[Wieża przy brodzie]] ma w posadzce otwór po czwartej linie.
- [[Księga przepraw]] wymienia pasażera, który zapłacił za przewóz dzwonu.
- Na odcisku pieczęci widać srebrne opiłki. Sprawdź [[Ołów w wosku|ich pochodzenie]].

## Na sesję
Zacznij od sceny [[Głos spod lodu]]. Zapytaj, kto z drużyny rozpoznał głos.`, {
    status: 'aktywny', next: 'Odnaleźć czwartą linę przed północą.', pinned: true,
    aliases: ['Dzwon topielców'], tags: ['śledztwo', 'bród']
  })
  add('dlug', 'wątek', 'Dług grabarza', `[[Otto Weiss]] wykopał w zeszłym roku sześć grobów na kredyt. Dziś wierzyciel zażądał zwrotu ziemi wraz z zawartością.

**Ślad** — na wekslu widnieje znak [[Kompania Solna|Kompanii Solnej]].`, {
    status: 'otwarty', next: 'Ustalić, kto wykupił sześć pustych grobów.'
  })
  add('imiona', 'wątek', 'Imiona pod lodem', `Dzieci z [[Graufeld]] ścierają śnieg z rzeki, żeby czytać litery w lodzie. [[Marta Fink]] rozpoznała pismo swojego ojca.

## Próba
Jeśli ktoś wypowie imię na głos, od strony [[Czarny Młyn|młyna]] odpowie mu gwizd.`, {
    status: 'aktywny', next: 'Porównać napis na rzece z listem ojca Marty.'
  })
  add('sol', 'wątek', 'Konwój bez cieni', `Siedem sań ruszyło po sól. Zawróciło sześć, choć w koleinach wciąż widać siedem par płóz. [[Kompania Solna]] żąda pełnego myta.

[[Bruno Holz]] może poświadczyć, kto siedział na ostatnich saniach.`, {
    status: 'aktywny', next: 'Podążyć śladem siódmych sań przez las.'
  })
  add('most', 'wątek', 'Myto za zmarłych', `[[Bractwo Przewoźników]] pobiera od wdów po groszu za każdy dzień mrozu. Rachunki chowa [[Elsa Krell]] w starym bucie.

**Stawka** — jeśli wdowy przestaną płacić, prom stanie na drugim brzegu.`, {
    status: 'otwarty', next: 'Zdobyć rachunki, zanim ruszy prom.'
  })
  add('piekarz', 'wątek', 'Popiół w chlebie', `W chlebie z miejskiego pieca trafiają się ludzkie zęby. [[Otto Weiss]] zapewnia, że piekarz bierze opał z cmentarza za jego zgodą.

Pierwszy worek szarej mąki przyszedł z [[Czarny Młyn|Czarnego Młyna]].`, {
    status: 'aktywny', next: 'Przesiać ostatni worek mąki z młyna.'
  })
  add('list', 'wątek', 'Rozkaz z pustej strażnicy', `Co ranek [[Lotte Voss]] znajduje w wartowni nowy rozkaz. Dziś ma zamknąć bramy [[Graufeld]] przed zachodem słońca.

List podpisano imieniem [[Kapitan Reuter|kapitana Reutera]]. Strażnicy pochowali go jesienią.`, {
    status: 'otwarty', next: 'Zaczaić się na posłańca przy zmianie warty.'
  })

  add('zakaz', 'konsekwencja', 'Zakaz przeprawy', `Po tym, jak [[Bruno Holz]] zerwał pieczęć z ładowni, [[Bractwo Przewoźników]] wywiesiło na przystani rysopisy drużyny.

**Wyjście** — oddanie księgi lub rękojmia dzwonniczki.`, {
    status: 'oczekująca', next: 'Czy Elsa poręczy za drużynę?', order: 1
  })
  add('lud', 'konsekwencja', 'Głodni u bram', `Drużyna ostrzegła mieszkańców przed skażoną mąką. Pod piekarnią zbiera się tłum. [[Lotte Voss]] ma pod rozkazami tylko dwóch ludzi.

Jeśli [[Kompania Solna]] otworzy spichlerz, rada odda jej prawo do poboru myta.`, {
    status: 'decyzja MG', next: 'Ustalić cenę otwarcia spichlerza.', order: 2
  })

  function scene(id, title, date, next, body) {
    add(id, 'wydarzenie', title, body, {
      date, next, status: 'planowane', order: ++sceneOrder
    })
  }
  let sceneOrder = 0
  scene('glos', 'Głos spod lodu', '12 Nachexen · świt', 'Kto odpowie na wołanie?',
    'Pod pomostem w [[Graufeld]] ktoś woła drużynę po imieniu. Gdy ktokolwiek odpowie, lód pęknie i wypłynie koniec liny. To trop w sprawie [[Czwarty dzwon|czwartego dzwonu]].')
  scene('targ', 'Sąd na targu', '12 Nachexen · rano', 'Wdowy oskarżają przewoźników.',
    'Trzy kobiety blokują drogę na targ. [[Lotte Voss]] prosi o dowód wymuszenia. W tłumie ktoś rozpoznaje twarz z ogłoszenia o [[Zakaz przeprawy|zakazie przeprawy]].')
  scene('piec', 'Przed zimnym piecem', '12 Nachexen · południe', 'Rozdzielić ostatnie bochenki.',
    'Piekarz wyciąga na ladę cztery bochenki. [[Głodni u bram|Tłum]] umilknie, gdy pierwszy z nich pęknie i wysypią się z niego zęby.')
  scene('barka', 'Barka w trzcinach', '12 Nachexen · zmierzch', 'Klucz ukryty w wiadrze smoły.',
    'Za zakolem stoi pusta barka. Na burcie świeży znak [[Bractwo Przewoźników|bractwa]]. [[Marta Fink]] poznaje po zapachu smołę, którą ojciec uszczelniał skrytkę.')
  scene('wybor', 'Ostatnie uderzenie', '12 Nachexen · północ', 'Przeciąć linę czy wydobyć dzwon?',
    'Na stopniach [[Wieża przy brodzie|wieży]] czeka [[Elsa Krell]] z siekierą. Obiecuje przeciąć linę, jeśli drużyna wyciągnie z wody jej brata. Z rzeki wystaje już sześć dłoni.')

  function session(id, order, title, date, body) {
    add(id, 'sesja', title, body, { order, date, status: 'rozegrana' })
  }
  session('droga', 1, 'Sanie na trakcie', '9 Nachexen 2512',
    '## Na sesji — co gracze widzieli\nDrużyna dotarła do [[Graufeld]] wraz z konwojem. [[Bruno Holz]] policzył ślady płóz. Przy bramie [[Lotte Voss]] zażądała listu przewozowego.\n\n## Otwarty trop\n[[Konwój bez cieni]]')
  session('chleb', 2, 'Cena bochenka', '10 Nachexen 2512',
    '## Decyzja drużyny\nPo odkryciu zębów w chlebie [[Marta Fink]] biła na alarm, dopóki piekarz nie zamknął sklepu.\n\n## Skutek\n[[Głodni u bram]]')
  session('ladownia', 3, 'Pieczęć na ładowni', '11 Nachexen 2512',
    '## Na sesji — co gracze widzieli\n[[Bruno Holz]] włamał się na barkę. Pod pokładem leżała [[Księga przepraw]] z podpisem [[Otto Weiss|Ottona Weissa]]. Tuż po północy z rzeki dobiegło bicie dzwonu.\n\n## Na następną sesję\n- [[Zakaz przeprawy]]\n- [[Głos spod lodu]]\n- Czy [[Elsa Krell]] wpuści drużynę na wieżę?')

  add('elsa', 'bn', 'Elsa Krell', `## Dzwonniczka
Na szyi nosi pęk mosiężnych kluczy. Zanim odpowie na pytanie, porusza wargami, jakby liczyła.

> Za trzy dzwony ręczę głową. Za czwarty zapłaciłam już bratem.

## Tylko dla MG
Wie, co kryje [[Wieża przy brodzie]]. Może uchylić [[Zakaz przeprawy|zakaz przeprawy]].`, {
    pinned: true, aliases: ['Dzwonniczka'], status: 'żyje', meta: { profesja: 'Dzwonniczka', relacja_druzyna: 1 }
  })
  add('otto', 'bn', 'Otto Weiss', 'Grabarz z [[Graufeld]]. Zasypia przy pracy, więc do łopaty przywiązał dzwoneczek. Boi się, że ktoś odkryje [[Dług grabarza|jego dług]].', {
    status: 'żyje', meta: { profesja: 'Grabarz', relacja_druzyna: 0 }
  })
  add('lotte', 'bn', 'Lotte Voss', 'Dowodzi nocną wartą w [[Graufeld]]. Nie czyta. Każdy [[Rozkaz z pustej strażnicy|rozkaz]] daje do odczytania dwóm różnym osobom.', {
    status: 'żyje', meta: { profesja: 'Sierżant', relacja_druzyna: -1 }
  })
  add('marta', 'bg', 'Marta Fink', '**Flisaczka.** Szuka ojca, który odpłynął na ostatniej barce przed mrozami. W kieszeni trzyma list z zatartym podpisem.\n\n## Cel\nOdczytać [[Imiona pod lodem|imiona pod lodem]].', { status: 'żyje' })
  add('bruno', 'bg', 'Bruno Holz', '**Były mytnik.** Na pamięć zna pieczęcie z obu stron granicy. [[Kompania Solna]] obiecała zwrócić mu posadę za odzyskanie brakujących sań.', { status: 'żyje' })
  add('miasto', 'lokacja', 'Graufeld', 'Przygraniczne miasteczko nad zamarzniętą rzeką. W dzień pachnie ługiem, nocą mokrą wełną.\n\n## Punkty orientacyjne\n- [[Wieża przy brodzie]] na zachodnim brzegu\n- [[Czarny Młyn]] za lasem', {
    tags: ['pogranicze'], pinned: true
  })
  add('wieza', 'lokacja', 'Wieża przy brodzie', 'Cegły poniżej linii wody są ciepłe. [[Elsa Krell]] trzyma w środku zapas nafty i księgę z nazwiskami topielców.\n\n**Wejścia** — drzwi od rynku i krata nad wodą.')
  add('mlyn', 'lokacja', 'Czarny Młyn', 'Na skraju lasu koło młyńskie obraca się pod prąd. W rynnie tkwi kawałek płótna z godłem [[Kompania Solna|Kompanii Solnej]].')
  add('bractwo', 'frakcja', 'Bractwo Przewoźników', 'Pilnuje jedynej legalnej przeprawy w [[Graufeld]]. Każdy nowicjusz składa przysięgę nad otwartą [[Księga przepraw|księgą]].', { aliases: ['Przewoźnicy'] })
  add('kompania', 'frakcja', 'Kompania Solna', 'Dzierżawi spichlerz i [[Czarny Młyn]]. Chce przejąć prom. W tym celu skupuje długi mieszkańców [[Graufeld]].')
  add('ksiega', 'przedmiot', 'Księga przepraw', 'Oprawa z rybiej skóry. Kartki pachną roztopionym łojem. Na ostatniej stronie [[Otto Weiss]] pokwitował przewóz dzwonu i sześciu pasażerów.', { tags: ['dowód'] })
  add('olow', 'sekret', 'Ołów w wosku', '## Tylko dla MG\nOpiłki w pieczęci pochodzą z ołowianych tabliczek nagrobnych. Gdy [[Elsa Krell]] przyłoży je do ucha, słyszy głos brata. To on ciągnie za linę na dnie rzeki.', {
    meta: { ujawniony: false }
  })
  add('trumny', 'sekret', 'Sześć kamiennych trumien', '## Tylko dla MG\n[[Otto Weiss]] sprzedał trumny jako balast. [[Bractwo Przewoźników]] przywiązało je do zatopionego dzwonu. Jeśli uwolnić choć jedną, dzwon rozbije lód pod pomostem.', {
    meta: { ujawniony: false }
  })
  return entries
}
