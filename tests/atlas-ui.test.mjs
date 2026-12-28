import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { createStore } from '../server/store.mjs'
import { atlas } from '../public/atlas.js'

const port = '1'.repeat(64) + '.png'
const town = '2'.repeat(64) + '.png'
const route = {
  id: 'bridge', file: port, label: 'Na most', layer: 'Straż',
  points: [{ x: .25, y: .5 }, { x: .75, y: .5 }]
}

function openMap(t, data = {}, anchor = '') {
  const { window } = new JSDOM('<main></main>')
  const find = selector => window.document.querySelector(selector)
  const db = new DatabaseSync(':memory:')
  const store = createStore(db)
  const { id } = store.save('world', {
    kind: 'mapa', title: 'Przeprawa',
    images: [{ file: port, caption: 'Port' }, { file: town, caption: 'Miasto' }],
    ...data
  })
  const entry = () => store.entry('world', id)
  const ctx = {
    entries: [entry()], index: { byId: new Map([[id, entry()]]) },
    persist(current, patch) {
      store.save('world', { id, version: current.version, ...patch })
      return entry()
    }
  }
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const previous = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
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
  view = atlas(entry(), ctx, find('main'), anchor)
  // JSDOM nie pobiera plików. Plansza ma proporcje 2:1, okno 400 × 200 px.
  const frame = find('.mapframe'), img = frame.querySelector('img')
  Object.defineProperties(img, { naturalWidth: { value: 1600 }, naturalHeight: { value: 800 } })
  Object.defineProperties(find('.maparea'), { clientWidth: { value: 400 }, clientHeight: { value: 200 } })
  frame.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400, height: 200 })
  const loaded = () => img.dispatchEvent(new window.Event('load'))
  loaded()
  function point(x, y) {
    frame.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 10 + x, clientY: 20 + y }))
  }
  function board(n) {
    const select = find('[data-board]')
    select.value = String(n)
    select.dispatchEvent(new window.Event('change'))
    loaded()
  }
  async function submit(values = {}) {
    const form = find('.atlas-form form')
    for (const [name, value] of Object.entries(values)) form.elements[name].value = value
    form.requestSubmit()
    await setImmediate()
  }
  return { find, entry, view, ctx, point, board, submit, click: selector => find(selector).click() }
}

test('rysowanie, zmiana przebiegu i potwierdzone usunięcie dotyczą wyłącznie wybranej trasy', async t => {
  const { entry, find, click, view, point, submit } = openMap(t, { mapRoutes: [route] })
  click('[data-at=route]')
  point(40, 100)
  assert.ok(find('[data-at=finish]').disabled)
  assert.ok(view.dirty())
  point(200, 50)
  click('[data-at=finish]')
  await submit({ label: 'Patrol', layer: 'Straż', note: 'Po zmroku', color: '#138172' })
  const patrol = entry().mapRoutes[1]
  assert.ok(patrol.id)
  assert.deepEqual(patrol, {
    id: patrol.id, file: port, label: 'Patrol', layer: 'Straż', note: 'Po zmroku', color: '#138172',
    points: [{ x: .1, y: .5 }, { x: .5, y: .25 }]
  })
  assert.equal(view.dirty(), false)
  assert.match(find('.atlas-selected').textContent, /Po zmroku/)
  click('[data-at=redraw]')
  click('[data-at=undo]')
  point(300, 150)
  click('[data-at=finish]')
  await submit({ label: 'Nocny patrol' })
  assert.deepEqual(entry().mapRoutes, [route, {
    ...patrol, label: 'Nocny patrol', points: [{ x: .1, y: .5 }, { x: .75, y: .75 }]
  }])
  click('[data-at=edit]')
  click('.atlas-form [data-remove]')
  assert.equal(entry().mapRoutes.length, 2)
  click('[data-ok]')
  await setImmediate()
  assert.deepEqual(entry().mapRoutes, [route])
  assert.equal(find('[data-feature=r1]'), null)
  assert.ok(find('.atlas-selected').hidden)
})

test('kalibracja na pionowym odcinku uwzględnia proporcje, pomiar można zapisać jako trasę', async t => {
  const { entry, point, click, find, submit } = openMap(t)
  click('[data-at=scale]')
  point(100, 50)
  point(100, 150)
  await submit({ distance: '0' })
  assert.match(find('.atlas-form [role=alert]').textContent, /większą od zera/)
  await submit({ distance: '2,5', unit: 'km' })
  assert.deepEqual(entry().mapScales, [{ file: port, unit: 'km', perWidth: 10 }])
  click('[data-at=measure]')
  point(50, 100)
  point(250, 100)
  point(250, 150)
  assert.match(find('.atlas-actions').textContent, /6,25 km/)
  assert.equal(entry().mapRoutes?.length ?? 0, 0)
  click('[data-at=finish]')
  await submit({ label: 'Obejście' })
  assert.match(find('.maplegend').textContent, /6,25 km/)
  const saved = entry().mapRoutes
  click('[data-at=scale]')
  point(100, 100)
  point(200, 100)
  click('.atlas-form [data-remove]')
  click('[data-ok]')
  await setImmediate()
  assert.deepEqual(entry().mapScales, [])
  assert.deepEqual(entry().mapRoutes, saved)
  assert.doesNotMatch(find('.maplegend').textContent, /km/)
})

test('warstwa ukrywa pinezkę, trasę i szczegóły tylko na bieżącej planszy', t => {
  const { entry, click, find, board } = openMap(t, {
    markers: [{ file: port, label: 'Strażnik', layer: 'Straż', x: .5, y: .5 }],
    mapRoutes: [route, { ...route, id: 'ferry', file: town, label: 'Prom' }],
    mapScales: [{ file: port, unit: 'km', perWidth: 10 }, { file: town, unit: 'm', perWidth: 800 }]
  }, 'r1')
  const original = entry()
  assert.equal(find('[data-board]').value, '1')
  assert.match(find('.atlas-selected').textContent, /Prom/)
  assert.match(find('.maplegend').textContent, /400 m/)
  board(0)
  assert.match(find('.maplegend').textContent, /5 km/)
  assert.doesNotMatch(find('.maplegend').textContent, /Prom/)
  click('[data-pin]')
  assert.equal(find('.atlas-selected').hidden, false)
  click('[data-layer]')
  assert.equal(find('[data-feature]'), null)
  assert.equal(find('[data-find]'), null)
  assert.ok(find('.atlas-selected').hidden)
  board(1)
  assert.ok(find('[data-feature=r1]'))
  assert.equal(find('[data-pin]'), null)
  assert.deepEqual(entry(), original)
})

test('pinezka znajduje kartę po aliasie, zachowuje cel po filtracji i otwiera drugą mapę', async t => {
  const { entry, ctx, click, find, point, submit } = openMap(t)
  const destination = {
    id: 'keep', title: 'Twierdza', kind: 'mapa', aliases: ['Biały Zamek'], images: [{ file: town }]
  }
  const visits = []
  ctx.entries.push(destination)
  ctx.index.byId.set(destination.id, destination)
  ctx.go = (...args) => visits.push(args)
  click('[data-add]')
  point(80, 120)
  const search = find('[name=search]')
  search.value = 'bialy'
  search.dispatchEvent(new window.Event('input'))
  search.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter' }))
  assert.equal(find('[name=target]').value, destination.id)
  search.value = 'inny wynik'
  search.dispatchEvent(new window.Event('input'))
  await submit({ symbol: 'portal', layer: 'Bramy', note: '<b>Tajna droga</b>' })
  const [pin] = entry().markers
  assert.equal(pin.label, destination.title)
  assert.equal(pin.target, destination.id)
  assert.equal(pin.symbol, 'portal')
  assert.equal(find('.atlas-selected p').textContent, pin.note)
  assert.equal(find('.atlas-selected p b'), null)
  click('[data-at=open]')
  assert.deepEqual(visits, [['atlas', destination.id]])
})

test('szkic blokuje zmianę planszy, a błąd zapisu pozostawia punkty i dane do ponowienia', async t => {
  const { entry, ctx, click, find, view, point, board, submit } = openMap(t, {
    markers: [{ file: port, label: 'Wieża', x: .75, y: .25 }]
  })
  const original = entry()
  click('[data-at=route]')
  click('[data-pin]')
  assert.ok(find('[data-board]').disabled)
  board(1)
  assert.equal(find('[data-board]').value, '0')
  point(100, 100)
  click('[data-at=finish]')
  const persist = ctx.persist
  ctx.persist = async () => { throw Error('Brak połączenia') }
  await submit({ label: 'Ucieczka', note: 'Tajny tunel' })
  assert.match(find('.atlas-form [role=alert]').textContent, /Brak połączenia/)
  assert.equal(find('[name=note]').value, 'Tajny tunel')
  assert.ok(view.dirty())
  assert.deepEqual(entry(), original)
  ctx.persist = persist
  await submit()
  assert.equal(view.dirty(), false)
  const [saved] = entry().mapRoutes
  assert.equal(saved.file, port)
  assert.equal(saved.label, 'Ucieczka')
  assert.equal(saved.note, 'Tajny tunel')
  assert.deepEqual(saved.points, [{ x: .75, y: .25 }, { x: .25, y: .5 }])
})
