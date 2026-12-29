import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { createStore } from '../server/store.mjs'
import { atlas } from '../public/atlas.js'

const file = 'c'.repeat(64) + '.jpg'
const other = 'd'.repeat(64) + '.jpg'
const start = { x: .15, y: .25 }, end = { x: .82, y: .66 }
const party = { file, label: 'Drużyna', symbol: 'party', note: 'Zwiadowca został w porcie', x: .25, y: .3 }

function openMap(t, withParty = true) {
  const { window } = new JSDOM('<main></main>')
  const find = sel => window.document.querySelector(sel)
  const db = new DatabaseSync(':memory:')
  const store = createStore(db)
  const { id } = store.save('world', {
    kind: 'mapa', title: 'Pogranicze', images: [{ file }, { file: other }],
    markers: [
      { file, label: 'Port', ...start }, { file, label: 'Gospoda', ...end },
      { ...party, file: other }, ...(withParty ? [party] : [])
    ],
    mapRoutes: [
      { file, id: 'trakt', label: 'Do gospody', stage: 'planned', target: 'wyprawa',
        note: 'Za bramą pobierają myto', points: [start, { x: .41, y: .4 }, end] },
      { file, id: 'skrot', label: 'Przez las', points: [start, end] },
      { file, id: 'most', label: 'Most', stage: 'travelled', points: [{ x: .05, y: .3 }, start] },
      { file, id: 'miasto', kind: 'region', label: 'Stare miasto',
        points: [start, end, { x: .8, y: .2 }] }
    ]
  })
  const entry = () => store.entry('world', id)
  const session = { id: 'wyprawa', title: 'Wyprawa', kind: 'sesja', status: 'rozegrana' }
  const patches = []
  const ctx = {
    entries: [entry(), session],
    index: { byId: new Map([[id, entry()], [session.id, session]]) },
    persist(current, patch) {
      patches.push(patch)
      store.save('world', { id, version: current.version, ...patch })
      return entry()
    }
  }
  const previous = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  let view
  t.after(() => {
    view?.stop()
    db.close()
    window.close()
    for (const [k, v] of Object.entries(previous)) {
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
    }
  })
  view = atlas(entry(), ctx, find('main'))
  const img = find('.mapframe img')
  Object.defineProperties(img, { naturalWidth: { value: 1600 }, naturalHeight: { value: 800 } })
  Object.defineProperties(find('.maparea'), { clientWidth: { value: 400 }, clientHeight: { value: 200 } })
  img.dispatchEvent(new window.Event('load'))
  function click(selector) {
    const node = find(selector)
    assert.ok(node, 'Nie znaleziono ' + selector)
    if (node.click) node.click()
    else node.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  }
  function filter(value) {
    const select = find('select[data-path-filter]')
    select.value = value
    assert.equal(select.value, value)
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
  }
  return { entry, patches, find, click, filter }
}

test('potwierdzenie przebycia trasy zapisuje jej stan i pozycję drużyny w jednej wersji mapy', async t => {
  const { entry, patches, click, find } = openMap(t)
  const before = entry()
  click('[data-feature=r0]')
  click('[data-at=arrive]')
  assert.equal(patches.length, 0)
  click('dialog [data-ok]')
  await setImmediate()
  assert.equal(patches.length, 1)
  assert.deepEqual(Object.keys(patches[0]).sort(), ['mapRoutes', 'markers'])
  const saved = entry()
  assert.deepEqual(saved.mapRoutes, [{ ...before.mapRoutes[0], stage: 'travelled' }, ...before.mapRoutes.slice(1)])
  assert.deepEqual(saved.markers, [...before.markers.slice(0, -1), { ...before.markers.at(-1), ...end }])
  assert.equal(find('dialog[open]'), null)
  click('[data-at=party]')
  assert.match(find('.atlas-selected').textContent, /Zwiadowca został w porcie/)
})

test('przejście nieoznaczoną trasą w drugą stronę dodaje drużynę na początku tylko na bieżącej planszy', async t => {
  const { entry, click } = openMap(t, false)
  const before = entry()
  click('[data-feature=r1]')
  click('[data-at=arrive]')
  click('dialog [name=destination][value=start]')
  click('dialog [data-ok]')
  await setImmediate()
  const saved = entry()
  assert.equal(saved.mapRoutes[1].stage, 'travelled')
  assert.deepEqual(saved.mapRoutes[1].points, before.mapRoutes[1].points)
  assert.deepEqual(saved.markers.slice(0, -1), before.markers)
  const groups = saved.markers.filter(m => m.symbol === 'party' && m.file === file)
  assert.equal(groups.length, 1)
  assert.deepEqual({ x: groups[0].x, y: groups[0].y }, start)
})

test('anulowanie dojścia nie modyfikuje pozycji ani trasy, a obszar nie ma opcji dojścia', async t => {
  const { entry, patches, click, find } = openMap(t)
  const before = entry()
  click('[data-feature=r0]')
  click('[data-at=arrive]')
  click('dialog [data-cancel]')
  await setImmediate()
  assert.equal(find('dialog[open]'), null)
  assert.equal(patches.length, 0)
  assert.deepEqual(entry(), before)
  click('[data-feature=r3]')
  assert.equal(find('[data-at=arrive]'), null)
})

test('filtr stanu trasy zmienia mapę i legendę bez ukrywania obszarów i pinezek', t => {
  const { filter, find, patches } = openMap(t)
  for (const [value, visible] of [['planned', 0], ['travelled', 2], ['neutral', 1], ['all', -1]]) {
    filter(value)
    for (const key of ['r0', 'r1', 'r2', 'r3', 'm0', 'm1', 'm3']) {
      const expected = visible < 0 || key === 'r' + visible || key === 'r3' || key.startsWith('m')
      assert.equal(!!find('[data-feature=' + key + ']'), expected, 'Plansza ' + value + ' ' + key)
      assert.equal(!!find('[data-find=' + key + ']'), expected, 'Legenda ' + value + ' ' + key)
    }
  }
  assert.equal(patches.length, 0)
})
