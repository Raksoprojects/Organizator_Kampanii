import test from 'node:test'
import assert from 'node:assert/strict'
import { relationLayout } from '../public/relations-layout.js'

function layout(mode, focusId, links) {
  const edges = links.map(([kind, from, to], i) => Object.freeze({ id: String(i), kind, from, to, note: '' }))
  const ids = new Set([focusId, ...links.flatMap(([, from, to]) => [from, to])])
  const byId = new Map([...ids, 'poza grafem'].map(id => [id, Object.freeze({ id, title: id })]))
  const nodes = relationLayout(mode, focusId, Object.freeze(edges), byId)
  assert.equal(nodes.length, ids.size)
  assert.deepEqual(new Set(nodes.map(n => n.id)), ids)
  for (const [i, a] of nodes.entries()) {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y))
    for (const b of nodes.slice(0, i)) {
      assert.ok(Math.abs(a.x - b.x) >= 176 + 24 || Math.abs(a.y - b.y) >= 78 + 24,
        `Zbyt bliskie karty: ${a.id}, ${b.id}`)
    }
  }
  return Object.fromEntries(nodes.map(n => [n.id, n]))
}

test('Samotna karta pozostaje na diagramie w każdym trybie', () => {
  for (const mode of ['family', 'org', 'diplomacy']) {
    assert.deepEqual(layout(mode, 'a', []), { a: { id: 'a', x: 0, y: 0 } })
  }
})

test('Trzy pokolenia mieszczą się w 800 × 420 px, pary sąsiadują, a dzieci zachowują kolejność gałęzi', () => {
  const links = [
    ['partner', 'g', 'h'], ['parent', 'g', 'c'], ['parent', 'h', 'c'],
    ['sibling', 'd', 'c'], ['partner', 'c', 'f'], ['partner', 'd', 'e'],
    ['adopt', 'c', 'b'], ['parent', 'd', 'a'],
  ]
  const p = layout('family', 'a', links)
  assert.deepEqual(p, layout('family', 'g', [...links].reverse()))
  assert.equal(p.g.y, p.h.y)
  assert.ok(p.g.y < p.c.y && p.c.y < p.a.y)
  assert.equal(p.c.y, p.d.y)
  assert.equal(p.a.y, p.b.y)
  for (const [a, b] of [[p.c, p.f], [p.d, p.e]]) {
    assert.equal(a.y, b.y)
    assert.equal(Math.abs(a.x - b.x), 208)
  }
  assert.equal(p.c.x < p.d.x, p.b.x < p.a.x)
  assert.ok(Object.values(p).every(n => n.x >= 0 && n.x + 176 <= 800 && n.y >= 0 && n.y + 78 <= 420))
})

test('Wspólne dziecko wyrównuje poziomy rodziców nawet bez relacji partnerskiej', () => {
  const p = layout('family', 'a', [['parent', 'a', 'b'], ['adopt', 'd', 'c'], ['parent', 'b', 'c']])
  assert.ok(p.a.y < p.b.y && p.b.y < p.c.y)
  assert.equal(p.b.y, p.d.y)
})

test('Oddziały są niżej niż centrala, a przywódca i członkowie są równo pod swoim oddziałem', () => {
  const p = layout('org', 'Jan', [
    ['branch', 'Gildia', 'Wschód'], ['branch', 'Gildia', 'Zachód'],
    ['leader', 'Wschód', 'Zofia'], ['member', 'Wschód', 'Jan'],
    ['member', 'Gildia', 'Jan'], ['member', 'Zachód', 'Adam'],
  ])
  assert.ok(p.Gildia.y < p.Wschód.y && p.Wschód.y < p.Jan.y)
  assert.equal(p.Wschód.y, p.Zachód.y)
  assert.equal(p.Jan.y, p.Zofia.y)
  assert.equal(p.Adam.y, p.Jan.y)
  assert.ok(p.Zofia.x < p.Jan.x && p.Jan.x < p.Adam.x)
})

test('Elipsa dyplomacji rośnie wraz z liczbą frakcji i zaczyna się od wybranej karty', () => {
  const kinds = ['ally', 'rival', 'enemy', 'trade']
  for (let n = 2; n <= 40; n++) {
    const links = Array.from({ length: n - 1 }, (_, i) => [kinds[i % 4], 'Zakon', String(i)])
    const p = layout('diplomacy', 'Zakon', links)
    assert.equal(p.Zakon.y, Math.min(...Object.values(p).map(node => node.y)))
  }
})
