import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { saveImage } from '../server/images.mjs'

// Współrzędne na autorskiej planszy Graufeld. Punkt (0,0) leży w lewym górnym rogu.
const point = (x, y) => ({ x: x / 1600, y: y / 1000 })

export function exampleAtlas(folder) {
  const png = readFileSync(new URL('../assets/demo/graufeld.png', import.meta.url))
  // Podgląd kart w testach nie potrzebuje na dysku kopii obrazu.
  const file = folder
    ? saveImage(folder, 'data:image/png;base64,' + png.toString('base64')).file
    : createHash('sha256').update(png).digest('hex') + '.png'
  function pin(x, y, label, target, layer, symbol, color, placeId, note) {
    return { file, ...point(x, y), label, target, layer, symbol, color, placeId, note }
  }
  function route(id, label, color, note, points) {
    return { file, id, label, color, note, layer: 'Szlaki', points: points.map(([x, y]) => point(x, y)) }
  }
  return {
    images: [{ file, caption: 'Graufeld i okolice · zima 2512 KI' }],
    markers: [
      pin(553, 488, 'Rynek w Graufeld', 'miasto', 'Miejsca', 'town', '#79412d', 'graufeld',
        'Przy studni przekupki pokazują, na której łodzi widziały ostatni worek mąki.'),
      pin(798, 411, 'Wieża przy brodzie', 'wieza', 'Miejsca', 'fort', '#79412d', 'wieza',
        'Od strony rzeki można dosięgnąć żelaznej kraty z pokładu promu.'),
      pin(1348, 308, 'Czarny Młyn', 'mlyn', 'Miejsca', 'town', '#79412d', 'mlyn',
        'Z mostku nad strumieniem widać, że koło obraca się pod prąd.'),
      pin(302, 492, 'Zachodnia brama', 'lotte', 'Miejsca', 'portal', '#79412d', 'brama',
        'Lotte Voss tutaj sprawdza listy przewozowe.'),
      pin(215, 307, 'Sześć pustych grobów', 'dlug', 'Tropy MG', 'clue', '#305455', 'cmentarz',
        'Otto Weiss pożyczył pieniądze na wykopanie grobów. Na wekslu jest znak Kompanii Solnej.'),
      pin(878, 559, 'Pod cienkim lodem', 'trumny', 'Tropy MG', 'danger', '#8e2834', 'zakole',
        'Czwarty dzwon ciągnie w dół sześć kamiennych trumien.'),
      pin(1030, 789, 'Barka w trzcinach', 'barka', 'Tropy MG', 'secret', '#305455', 'zakole',
        'Propozycja sceny o zmierzchu. Klucz ukryty w wiadrze smoły.')
    ],
    mapRoutes: [
      route('trakt-solny', 'Trakt solny do młyna', '#a14920',
        'Odcinek między pomostami pokonuje się promem. Sprawdź, czy drużynie wolno jeszcze korzystać z przeprawy.',
        [[47, 577], [148, 561], [300, 519], [431, 498], [553, 488], [713, 485], [799, 493],
          [968, 493], [1081, 504], [1131, 484], [1148, 399], [1171, 353], [1213, 291],
          [1237, 269], [1266, 262], [1304, 268], [1339, 278], [1348, 308]]),
      { ...route('nocny-kurs', 'Nocny kurs do zakola', '#204a61',
        'Łamacze Kry wycinają przesmyk przy murze. Szukaj czerwonego sznura na zachodnim brzegu.',
        [[852, 493], [878, 559], [912, 614], [989, 685], [1037, 741], [1046, 769], [1030, 789]]),
        stage: 'planned', target: 'glos' },
      { file, id: 'mury', kind: 'region', label: 'W obrębie murów', layer: 'Rewiry', target: 'miasto',
        note: 'Po ostatnim dzwonie straż zamyka bramy. Spóźnieni nocują przy promie.',
        color: '#84392a', fill: '#d78532', opacity: 24,
        points: [[302,500],[334,398],[453,342],[539,310],[684,325],[762,382],[805,573],
          [731,642],[508,692],[386,637],[320,580]].map(([x,y])=>point(x,y)) },
      { file, id: 'kra', kind: 'region', label: 'Cienki lód na zakolu', layer: 'Rewiry', target: 'trumny',
        note: 'Pod śniegiem widać pęknięcia. Przy zachodnim brzegu lód załamuje się pod ciężarem wozu.',
        color: '#154e62', fill: '#3586ab', opacity: 36,
        points: [[831,523],[961,520],[994,591],[1080,668],[1126,740],[1014,807],[968,738],
          [897,682],[854,610]].map(([x,y])=>point(x,y)) }
    ],
    mapScales: [{ file, unit: 'm', perWidth: 1400 }]
  }
}
