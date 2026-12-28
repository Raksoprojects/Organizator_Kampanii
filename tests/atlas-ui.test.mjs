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
const region = {
  id: 'harbour', file: port, label: 'Port', kind: 'region', layer: 'Dzielnice',
  color: '#315780', fill: '#89cdef', opacity: 30, target: 'dock', note: 'Tajny skład',
  points: [{ x: .25, y: .25 }, { x: .75, y: .25 }, { x: .75, y: .75 }, { x: .25, y: .75 }]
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

test('drużyna zmienia miejsce po kliknięciu osady, zachowuje notatkę i nie zasłania odnośników', async t => {
  const { entry, ctx, click, submit, find, board } = openMap(t, { markers: [
    {file:port,label:'Gród',x:.2,y:.6,target:'village',mapTarget:'detail'},
    {file:port,label:'Karczma',x:.7,y:.5}
  ] })
  const visits=[]
  ctx.go=(...args)=>visits.push(args)
  ctx.index.byId.set('village',{id:'village',kind:'lokacja',title:'Gród',body:'> [!info] W skrócie\n> **Gród nad rzeką.**'})
  ctx.index.byId.set('detail',{id:'detail',kind:'mapa',title:'Podgrodzie',images:[{file:town}]})
  click('[data-pin="0"]')
  assert.match(find('.atlas-selected').textContent,/Gród nad rzeką/)
  click('[data-at=open]')
  click('[data-at=local]')
  assert.deepEqual(visits,[['entry','village'],['atlas','detail']])
  click('[data-at=here]')
  await submit({note:'Ranny zwiadowca'})
  const group=entry().markers[2]
  assert.equal(group.symbol,'party')
  assert.equal(group.x,.2)
  click('[data-pin="1"]')
  click('[data-at=here]')
  await setImmediate()
  assert.equal(entry().markers.length,3)
  assert.deepEqual(entry().markers[2],{...group,x:.7,y:.5})
  click('[data-at=party]')
  assert.match(find('.atlas-selected').textContent,/Karczma/)
  assert.match(find('.atlas-selected').textContent,/Ranny zwiadowca/)
  board(1)
  assert.equal(find('.atlas-party'),null)
})

test('pomiar z dwóch pinezek działa z tabelą również przed kalibracją skali',async t=>{
  const {click,ctx,find}=openMap(t,{markers:[
    {file:port,label:'Port',x:.2,y:.5},{file:port,label:'Gród',x:.8,y:.6}
  ]})
  ctx.api=async()=>({routes:[{from:'Port',to:'Gród',miles:31,type:'road',page:4}],speeds:[]})
  click('[data-at=measure]')
  click('[data-pin="0"]')
  click('[data-pin="1"]')
  click('[data-at=journey]')
  await setImmediate()
  assert.match(find('.journey-route').textContent,/31 mi/)
  assert.match(find('.journey-map').textContent,/Brak skali/)
})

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

test('rysowanie obszaru oblicza pole, a kliknięcie wewnątrz granic prowadzi do karty lokacji', async t => {
  const { entry, ctx, click, find, point, submit, view } = openMap(t, {
    mapRoutes: [route], mapScales: [{ file: port, unit: 'km', perWidth: 10 }]
  })
  const dock = { id: region.target, title: region.label, kind: 'lokacja' }
  const visits = []
  ctx.entries.push(dock)
  ctx.index.byId.set(dock.id, dock)
  ctx.go = (...args) => visits.push(args)
  click('[data-at=region]')
  point(100, 50)
  point(300, 50)
  assert.ok(find('[data-at=finish]').disabled)
  point(300, 150)
  assert.equal(find('[data-at=finish]').disabled, false)
  point(100, 150)
  // Połowa szerokości i połowa wysokości planszy 10 × 5 km.
  assert.match(find('.atlas-actions').textContent, /12,5 km²/)
  click('[data-at=finish]')
  await submit({ target: dock.id, color: region.color, fill: region.fill, opacity: '30',
    layer: region.layer, note: region.note })
  const saved = entry().mapRoutes[1]
  assert.ok(saved.id)
  assert.deepEqual(saved, { ...region, id: saved.id })
  assert.equal(view.dirty(), false)
  assert.match(find('[data-find=r1]').textContent, /12,5 km²/)
  assert.equal(find('.atlas-lines [data-feature]').dataset.feature, 'r1', 'Trasę należy narysować nad obszarem')
  click('[data-at=unselect]')
  const shape = find('[data-feature=r1] polygon[fill]')
  assert.equal(shape.getAttribute('stroke'), region.color)
  assert.equal(shape.getAttribute('fill'), region.fill)
  assert.equal(shape.getAttribute('fill-opacity'), '0.3')
  shape.dispatchEvent(new window.MouseEvent('click', { bubbles: true }))
  assert.match(find('.atlas-selected small').textContent, /12,5 km²/)
  assert.equal(find('.atlas-selected p').textContent, region.note)
  click('[data-at=open]')
  assert.deepEqual(visits, [['entry', dock.id]])
})

test('przecinające się granice blokują zapis i pozwalają skorygować szkic bez ponownego rysowania', async t => {
  const { entry, click, find, point, submit, view } = openMap(t)
  const original = entry()
  click('[data-at=region]')
  point(100, 50)
  point(300, 150)
  point(300, 50)
  point(100, 150)
  click('[data-at=finish]')
  assert.match(find('.atlas-hint').textContent, /przecinać/)
  assert.equal(find('.atlas-form'), null)
  assert.ok(find('[data-vertex="3"]'))
  assert.ok(view.dirty())
  assert.deepEqual(entry(), original)
  click('[data-at=undo]')
  document.body.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'z' }))
  assert.equal(find('[data-vertex="2"]'), null)
  point(100, 150)
  click('[data-at=finish]')
  await submit({ label: 'Nabrzeże' })
  assert.deepEqual(entry().mapRoutes[0].points, [region.points[0], region.points[2], region.points[3]])
  assert.equal(view.dirty(), false)
})

test('zmiana granic pozwala przenieść wybrany punkt, wstawić punkt na ostatnim boku i cofnąć usunięcie', async t => {
  const { entry, click, find, point, submit } = openMap(t, { mapRoutes: [route, region] }, 'r1')
  click('[data-at=redraw]')
  click('[data-vertex="1"]')
  point(350, 50)
  click('[data-between="3"]')
  assert.equal(find('[data-vertex="4"]').getAttribute('aria-pressed'), 'true')
  point(50, 100)
  click('[data-vertex="2"]')
  click('[data-at=remove-vertex]')
  assert.equal(find('[data-vertex="4"]'), null)
  click('[data-at=undo]')
  assert.ok(find('[data-vertex="4"]'))
  assert.deepEqual(entry().mapRoutes, [route, region])
  click('[data-at=finish]')
  await submit()
  const points = [region.points[0], { x: .875, y: .25 }, ...region.points.slice(2), { x: .125, y: .5 }]
  assert.deepEqual(entry().mapRoutes, [route, { ...region, points }])
})

test('po usunięciu ostatniego wierzchołka przycisk cofania i Ctrl+Z potrafią odtworzyć granice', async t => {
  const { entry, click, find, submit } = openMap(t, { mapRoutes: [region] }, 'r0')
  const removeFirst = () => {
    click('[data-vertex="0"]')
    click('[data-at=remove-vertex]')
  }
  click('[data-at=redraw]')
  for (let i = 0; i < region.points.length; i++) removeFirst()
  assert.equal(find('[data-vertex]'), null)
  assert.ok(find('[data-at=finish]').disabled)
  assert.equal(find('[data-at=undo]').disabled, false)
  click('[data-at=undo]')
  assert.ok(find('[data-vertex="0"]'))
  removeFirst()
  document.body.dispatchEvent(new window.KeyboardEvent('keydown', { bubbles: true, ctrlKey: true, key: 'z' }))
  assert.ok(find('[data-vertex="0"]'))
  for (let i = 1; i < region.points.length; i++) click('[data-at=undo]')
  click('[data-at=finish]')
  await submit()
  assert.deepEqual(entry().mapRoutes, [region])
})

test('ukrycie warstwy i usunięcie obszaru nie zmieniają trasy ani granic na innej planszy', async t => {
  const other = { ...region, file: town, id: 'town' }
  const { entry, find, click, board } = openMap(t, { mapRoutes: [route, region, other] }, 'r1')
  click('[data-layer="1"]')
  assert.ok(find('.atlas-selected').hidden)
  assert.equal(find('[data-feature=r1]'), null)
  assert.equal(find('[data-find=r1]'), null)
  assert.ok(find('[data-feature=r0]'))
  click('[data-layer="1"]')
  click('[data-find=r1]')
  click('[data-at=edit]')
  click('.atlas-form [data-remove]')
  assert.deepEqual(entry().mapRoutes, [route, region, other])
  click('[data-ok]')
  await setImmediate()
  assert.deepEqual(entry().mapRoutes, [route, other])
  assert.equal(find('.atlas-region'), null)
  board(1)
  assert.ok(find('[data-feature=r1] polygon'))
  assert.equal(find('[data-feature=r0]'), null)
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
