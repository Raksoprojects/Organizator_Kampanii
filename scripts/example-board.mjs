export function exampleBoard() {
  const card = (cardId, color, x, y) => ({ id: cardId, kind: 'card', cardId, color, x, y })
  const note = (id, x, y, title, text) => ({ id, kind: 'note', color: 'violet', x, y, title, text })
  const edge = (from, to, label) => ({ id: `${from}-${to}`, from, to, label })
  return {
    title: 'Kto ciągnie za linę?',
    nodes: [
      card('bruno', 'green', 0, 0),
      card('ksiega', 'gold', 360, 0),
      card('otto', 'red', 720, 0),

      note('pasazerowie', 0, 196, 'Sześciu pasażerów',
        'Na wiekach trumien kredą wypisano nazwiska z księgi.'),
      card('hist-ladunek', 'blue', 360, 196),
      card('trumny', 'red', 720, 196),

      card('elsa', 'green', 0, 392),
      note('brat', 360, 392, 'Brat Elsy',
        'Gdy Elsa woła go po imieniu, lina na chwilę wiotczeje.'),
      card('dzwon', 'gold', 720, 392)
    ],
    edges: [
      edge('bruno', 'ksiega', 'znalazł'),
      edge('ksiega', 'otto', 'wskazuje'),
      edge('ksiega', 'hist-ladunek', 'opisuje'),
      edge('hist-ladunek', 'pasazerowie', 'wyjaśnia'),
      edge('otto', 'trumny', 'sprzedał'),
      edge('trumny', 'dzwon', 'obciąża'),
      edge('elsa', 'brat', 'szuka'),
      edge('brat', 'dzwon', 'kołysze')
    ]
  }
}
