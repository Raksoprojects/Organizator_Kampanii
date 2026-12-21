import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { relationPath } from '../public/relation-path.js'
import { showRelationPath } from '../public/relation-route.js'

const edge = (from, to, kind = 'parent') => Object.freeze({ from, to, kind, note: 'Poufna notatka MG' })

test('Najkrótsza droga omija dłuższą gałąź i zachowuje oryginalne więzi przy zmianie kierunku', () => {
  const first = edge('b', 'a'), second = edge('b', 'c')
  const edges = Object.freeze([
    edge('a', 'd'), edge('d', 'e'), edge('e', 'c'), first, second, edge('b', 'c', 'adopt')
  ])
  const path = relationPath(edges, 'a', 'c')
  assert.deepEqual(path, [{ edge: first, from: 'a', to: 'b' }, { edge: second, from: 'b', to: 'c' }])
  assert.equal(path[0].edge, first)
  assert.equal(path[1].edge, second)
  assert.deepEqual(relationPath(edges, 'c', 'b'), [{ edge: second, from: 'c', to: 'b' }])
})

test('Ta sama karta daje pustą drogę, a rozłączne sieci i samotne karty nie mają połączenia', () => {
  const edges = [edge('a', 'b'), edge('b', 'c'), edge('c', 'a'), edge('d', 'e')]
  assert.deepEqual(relationPath([], 'a', 'a'), [])
  assert.equal(relationPath(edges, 'a', 'e'), null)
  assert.equal(relationPath(edges, 'f', 'a'), null)
  assert.equal(relationPath([], 'a', 'b'), null)
})

function open(t, entries, edges) {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  window.HTMLDialogElement.prototype.close ??= function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  for (const key of ['window', 'document']) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value: window[key] })
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key])
  }
  t.after(() => window.close())
  const index = { byId: new Map(entries.map(e => [e.id, e])) }
  const go = t.mock.fn()
  const d = showRelationPath({ entries, index, go }, edges, 'a')
  const input = d.querySelector('input')
  const search = text => {
    input.value = text
    input.dispatchEvent(new window.Event('input'))
  }
  return { d, go, search }
}

const origin = { id: 'a', title: 'Jan', kind: 'bg' }

test('Droga łączy rodzinę, hierarchię i dyplomację, pokazuje role bez notatek i otwiera kartę', t => {
  const { d, go, search } = open(t, [
    origin, { id: 'b', title: 'Ewa', kind: 'bn' },
    { id: 'c', title: 'Straż', kind: 'frakcja', path: 'Port/Straż.md' },
    { id: 'd', title: 'Straż', kind: 'frakcja', path: 'Dwór/Straż.md', aliases: ['Żółty miecz'] },
    { id: 'e', title: 'Mila', kind: 'bg' },
    { id: 'f', title: 'Tajemnica', kind: 'sekret' },
    { id: 'g', title: 'Usunięta', kind: 'bn', deleted: true }
  ], [edge('b', 'a'), edge('c', 'b', 'member'), edge('d', 'c', 'ally'), edge('d', 'e', 'leader')])
  const ids = () => [...d.querySelectorAll('[data-pick]')].map(b => b.dataset.pick)
  assert.deepEqual(ids(), ['b', 'c', 'd', 'e'])
  search('straz')
  assert.deepEqual(ids(), ['c', 'd'])
  assert.match(d.querySelector('[data-pick="d"]').textContent, /Frakcja · Dwór\/Straż.md/)
  search('  ZOLTY   straz ')
  assert.deepEqual(ids(), ['d'])
  d.querySelector('[data-pick] small').click()
  assert.match(d.textContent, /Sojusznik ↔ Sojusznik/)
  d.querySelector('[data-back]').click()
  search('mila')
  d.querySelector('[data-pick]').click()
  assert.deepEqual([...d.querySelectorAll('[data-card]')].map(b => b.dataset.card), ['a', 'b', 'c', 'd', 'e'])
  assert.match(d.textContent, /Dziecko ← Rodzic/)
  assert.match(d.textContent, /Członek ← Frakcja/)
  assert.match(d.textContent, /Frakcja → Przywódca/)
  assert.doesNotMatch(d.innerHTML, /Poufna notatka/)
  d.querySelector('[data-card="c"]').click()
  assert.equal(d.open, false)
  assert.deepEqual(go.mock.calls[0].arguments, ['entry', 'c'])
})

test('Stronicowanie ogranicza listę, a brak trafień i brak połączenia to różne stany', t => {
  const targets = Array.from({ length: 21 }, (_, i) => ({ id: String(i), kind: 'bn', title: 'Postać ' + i }))
  const { d, search } = open(t, [origin, ...targets], [])
  assert.equal(d.querySelectorAll('[data-pick]').length, 20)
  d.querySelector('[data-next]').click()
  assert.equal(d.querySelectorAll('[data-pick]').length, 1)
  d.querySelector('[data-pick="20"]').click()
  assert.match(d.querySelector('[data-preview]').textContent, /Brak połączenia/)
  d.querySelector('[data-back]').click()
  search('Nic')
  assert.match(d.querySelector('[data-search]').textContent, /Brak wyników/)
  search('Postać 0')
  assert.equal(d.querySelector('[data-pick]').dataset.pick, '0')
})
