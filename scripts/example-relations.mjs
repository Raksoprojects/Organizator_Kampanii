export function exampleRelations() {
  const edge = (kind, from, to, note) => ({ kind, from, to, note })
  return [
    edge('sibling', 'elsa', 'jost', 'Gdy Elsa woła brata po imieniu, lina na chwilę wiotczeje.'),
    edge('partner', 'ida', 'lorenz', 'Na ślub dostali od przewoźników łódź. Dziś stoi pod wieżą.'),
    edge('parent', 'ida', 'elsa', 'Ida nauczyła córkę prowadzić rachunki. Rozpozna jej pismo.'),
    edge('parent', 'ida', 'jost', 'Ida wyszyła na rękawicach syna dwa białe wiosła.'),
    edge('parent', 'lorenz', 'elsa', 'Ojciec prosi Elsę, żeby po zmroku nie schodziła na pomost.'),
    edge('parent', 'lorenz', 'jost', 'Lorenz wciąż wpisuje syna na listę załogi.'),
    edge('partner', 'arno', 'berta', 'Od czterdziestu zim wspólnie łatają żagiel pierwszego promu.'),
    edge('parent', 'arno', 'lorenz', 'Arno kazał synowi zamknąć przesmyk pod murem.'),
    edge('parent', 'berta', 'lorenz', 'Tylko syn wie, gdzie Berta schowała przywilej wdów.'),

    edge('branch', 'bractwo', 'lamacze', 'Starszy Bractwa wyznacza trasę promu, a Łamacze torują drogę.'),
    edge('leader', 'bractwo', 'arno', 'Przechowuje pieczęć sześciu rodzin.'),
    edge('member', 'bractwo', 'elsa', 'Dzwonniczka wzywa prom i przechowuje rachunki.'),
    edge('leader', 'lamacze', 'lorenz', 'O świcie rozdziela bosaki i wyznacza zmiany.'),
    edge('member', 'lamacze', 'jost', 'Od nocy zerwanej liny nikt nie zajął jego miejsca.'),
    edge('leader', 'warta', 'lotte', 'Po pogrzebie kapitana przejęła klucze do strażnicy.'),
    edge('member', 'kompania', 'ida', 'Prowadzi księgę wag w składzie soli.'),

    edge('ally', 'bractwo', 'warta', 'W zamian za ochronę przystani przewoźnicy wożą strażników za darmo.'),
    edge('rival', 'bractwo', 'kompania', 'Kupcy chcą przejąć prawo do poboru myta.'),
    edge('trade', 'kompania', 'lamacze', 'Za każdy nocny kurs pod murem kupcy płacą solą.'),
    edge('enemy', 'lamacze', 'warta', 'Straż konfiskuje bosaki. Łamacze wycinają przeręble na trasie patroli.'),

    edge('mentor', 'ida', 'elsa', 'Ida uczyła córkę czytać księgi myta. Pismo obu jest niemal identyczne.'),
    edge('debt', 'elsa', 'berta', 'Za naprawę dzwonu Elsa obiecała babce pierwszy zarobek z wiosennego promu.'),
    edge('aid', 'elsa', 'jost', 'W ostatnią noc przed zniknięciem Josta siostra zastąpiła go na wachcie.'),
    edge('work', 'bractwo', 'elsa', 'Bractwo płaci Elsie za prowadzenie rachunków i wzywanie promu.'),
    edge('clash', 'elsa', 'lorenz', 'Elsa chce otworzyć przejście pod murem. Lorenz odmawia wydania klucza.')
  ]
}
