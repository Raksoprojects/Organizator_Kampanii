// Jedna karta może przydać się i w planie sesji, i w archiwum Graufeld.
export function exampleCollections() {
  return [
    {
      id: 'sesja', title: 'Sesja IV · Pod lodem', parent: '', icon: 'book-open',
      description: 'O świcie spod pomostu ktoś woła drużynę po imieniu. Zapytaj graczy, czyj głos rozpoznają. Kto odpowie pierwszy?',
      entries: ['glos', 'dzwon', 'elsa', 'wieza', 'ksiega', 'zakaz']
    },
    {
      id: 'sceny', title: 'Od świtu do północy', parent: 'sesja', icon: 'compass',
      description: 'Możliwe sceny na 12. dzień Nachexen. Jeśli bohaterowie ominą targ, Berta może przynieść żagiel pod wieżę.',
      entries: ['glos', 'targ', 'piec', 'barka', 'wybor']
    },
    {
      id: 'tropy', title: 'Tropy i sekrety', parent: 'sesja', icon: 'key-round',
      description: 'Na pieczęci widać srebrne opiłki. Co zdradzi porównanie wosku z zapisem w księdze przepraw?',
      entries: ['ksiega', 'olow', 'trumny', 'dlug', 'imiona']
    },
    {
      id: 'okolice', title: 'Graufeld i okolice', parent: '', icon: 'map',
      description: 'Z rynku przez kamienny bród do młyna. Przy wieży warto sprawdzić, dokąd prowadzi otwór po czwartej linie.',
      entries: ['mapa-graufeld', 'miasto', 'wieza', 'mlyn']
    },
    {
      id: 'spory', title: 'Spory o chleb i sól', parent: 'okolice', icon: 'flag',
      description: 'Kto nakarmi mieszkańców, gdy skończą się ostatnie bochenki? Przed otwarciem spichlerza ustal cenę, jakiej zażąda Kompania.',
      entries: ['piekarz', 'lud', 'kompania', 'sol', 'most']
    },
    {
      id: 'ludzie', title: 'Ludzie znad rzeki', parent: '', icon: 'users',
      description: 'Marta szuka ojca, a Bruno liczy ślady sań. Kogo z miejscowych przekonają, by pomógł im przeprawić się przez rzekę?',
      entries: ['marta', 'bruno', 'elsa', 'otto', 'lotte']
    },
    {
      id: 'krellowie', title: 'Ród Krellów', parent: 'ludzie', icon: 'gem',
      description: 'Co rano na progu wieży leży mokra rękawica Josta. Co wie o niej jego rodzina?',
      entries: ['elsa', 'jost', 'lorenz', 'ida', 'arno', 'berta']
    },
    {
      id: 'frakcje', title: 'Straż i przewoźnicy', parent: 'ludzie', icon: 'swords',
      description: 'Kto podpisuje rozkazy zmarłego kapitana i kto naprawdę rządzi na przystani?',
      entries: ['warta', 'lotte', 'kapitan', 'list', 'bractwo', 'lamacze']
    },
    {
      id: 'kronika', title: 'Kronika Graufeld', parent: '', icon: 'feather',
      description: 'Trzy rozegrane sesje. Ostatniej nocy Bruno znalazł podpis grabarza, a drużyna usłyszała czwarty dzwon.',
      entries: ['droga', 'chleb', 'ladownia', 'hist-konwoj', 'hist-piekarnia', 'hist-pieczec', 'hist-bicie']
    },
    {
      id: 'dzieje', title: 'Przed zimą', parent: 'kronika', icon: 'scroll',
      description: 'Od pierwszego promu do nocy, w której zaginął Jost. Kiedyś czwarty dzwon ostrzegał przewoźników przed krą.',
      entries: ['hist-brod', 'hist-wieza', 'hist-myto', 'hist-mlyn', 'hist-weksel', 'hist-reuter', 'hist-ladunek', 'hist-zatopienie']
    }
  ]
}
