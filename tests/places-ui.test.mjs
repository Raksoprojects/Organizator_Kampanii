import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { atlas } from '../public/atlas.js'
import { openPlaces } from '../public/places.js'
import { placeReader } from '../server/places.mjs'

const coast = 'e'.repeat(64) + '.jpg'
const plan = 'f'.repeat(64) + '.jpg'
const map = {
  id: 'm', kind: 'mapa', title: 'Wybrzeże', images: [{ file: coast }, { file: plan }],
  markers: [
    { file: coast, label: 'Zatoka', x: .6, y: .4, placeId: 'zatoka' },
    { file: coast, label: 'Latarnia', x: .2, y: .8, target: 'wieza', mapTarget: 'wyspa', note: 'Tylko MG. Schowek w murze.' },
    { file: plan, label: 'Stara Przystań', x: .5, y: .5, placeId: 'port' }
  ]
}
const sample = {
  places: [
    { id: 'zatoka', name: 'Zatoka', type: 'region' },
    { id: 'port', name: 'Stara Przystań', parent: 'zatoka', type: 'miasto', aliases: ['Żeglarski Gród'] },
    { id: 'latarnia', name: 'Latarnia', parent: 'port', type: 'wieża' },
    { id: 'las', name: 'Las', type: 'las' }
  ],
  sources: [
    { id: 'opis', title: 'Kronika zatoki', edition: '2', label: 'Przewodnik' },
    { id: 'plan', title: 'Zaginiony okręt', scenario: true }
  ],
  topics: [
    { title: 'Port', summary: 'Budynek z **kamienia**.', kind: 'miejsce', places: ['port', 'zatoka'],
      refs: [{ src: 'opis', page: 5, pageEnd: 8 }] },
    { title: 'Tajemnica przystani', summary: 'Tajny list.', spoiler: true, kind: 'bn', places: ['port'], refs: [{ src: 'opis' }] },
    { title: 'Sztorm', summary: 'Statek może zatonąć.', kind: 'przygoda', places: ['port'], refs: [{ src: 'plan' }] }
  ]
}

function setup(t, data = sample) {
  const { window } = new JSDOM('<main></main>')
  const find = css => window.document.querySelector(css)
  const click = css => {
    const node = find(css)
    assert.ok(node, 'Nie znaleziono ' + css)
    node.click()
  }
  const previous = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const read = placeReader(data)
  const entries = [structuredClone(map), { id: 'wieza', kind: 'lokacja', title: 'Kamienna wieża' },
    { id: 'wyspa', kind: 'mapa', title: 'Wyspa', images: [{ file: coast }] }]
  const ctx = {
    entries, index: { byId: new Map(entries.map(e => [e.id, e])) },
    api: async url => {
      const { pathname, searchParams } = new URL(url, 'http://localhost')
      assert.equal(pathname, '/api/places')
      return structuredClone(read(searchParams))
    },
    persist(current, patch) {
      entries[0] = { ...current, ...patch }
      ctx.index.byId.set(current.id, entries[0])
      return entries[0]
    }
  }
  let view
  t.after(() => {
    view?.stop()
    window.close()
    for (const [k,v] of Object.entries(previous)) {
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
    }
  })
  return { ctx, click, find, entry: () => entries[0], start: () => { view = atlas(entries[0], ctx, find('main')) } }
}

test('spis miejsc prowadzi od regionu do latarni, pozwala cofnąć wybór i przejść do pinezki po aliasie', async t => {
  const { ctx, find, click, entry } = setup(t)
  const jumps = []
  ctx.atlas = (e, i) => jumps.push([e.id, i])
  openPlaces(ctx, { id: 'zatoka' })
  await setImmediate()
  click('.pg-children [data-place="port"]')
  assert.equal(find('.pg-title h2').textContent, 'Stara Przystań')
  click('.pg-children [data-place="latarnia"]')
  assert.ok(find('.pg-crumbs [data-place="zatoka"]'))
  click('[data-history]')
  assert.equal(find('.pg-title h2').textContent, 'Stara Przystań')
  click('[data-back-list]')
  const search = find('[data-filter-places]')
  search.value = 'zeglarski grod'
  search.dispatchEvent(new window.Event('input'))
  assert.equal(find('.pg-count').textContent, '1 z 4 miejsc')
  click('.pg-list [data-place="port"]')
  click('[data-jump]')
  assert.deepEqual(jumps, [[entry().id, 2]])
  assert.equal(find('dialog'), null)
})

test('miejsce bez pinezki otwiera okolicę bez przypisywania współrzędnych miasta do budynku', async t => {
  const { ctx, click, find, entry } = setup(t)
  let jump
  openPlaces(ctx,{id:'latarnia',jump:(m,i)=>{jump=[m.id,i]}})
  await setImmediate()
  assert.equal(find('[data-jump]'),null)
  assert.match(find('[data-area]').textContent,/Pokaż okolicę · Stara Przystań/)
  click('[data-area]')
  assert.deepEqual(jump,['m',2])
  assert.deepEqual(entry().markers,map.markers)
})

test('zmiana wyszukiwania nie pozwala połączyć pinezki z poprzednim wynikiem', async t => {
  const { ctx, find, click } = setup(t)
  let linked
  openPlaces(ctx, { id:'port', attach:p=>{linked=p.id} })
  await setImmediate()
  click('[data-back-list]')
  const search = find('[data-filter-places]')
  for (const q of ['bez wyniku','', 'Latarnia']) {
    search.value = q
    search.dispatchEvent(new window.Event('input'))
    assert.equal(Boolean(find('[data-attach-place]')),q==='Latarnia')
    assert.ok(!find('dialog').classList.contains('pg-reading'))
  }
  click('[data-attach-place]')
  assert.equal(linked,'latarnia')
})

test('spoilery, scenariusze i pośrednie wzmianki pozostają zwinięte również jako pierwszy wynik', async t => {
  const { ctx, find, click } = setup(t)
  openPlaces(ctx, { id: 'port' })
  await setImmediate()
  assert.ok(find('.pg-entry').open)
  assert.equal(find('.pg-entry p strong').textContent, 'kamienia')
  assert.match(find('.pg-entry small').textContent, /Kronika zatoki.*s\. 5–8/)
  for (const [group, warning] of [['story', /Scenariusz/], ['people', /spoilery/]]) {
    click('[data-group-filter="' + group + '"]')
    await setImmediate()
    assert.equal(find('.pg-entry').open, false)
    assert.match(find('.pg-entry summary').textContent, warning)
  }
  click('.pg-crumbs [data-place="zatoka"]')
  await setImmediate()
  assert.equal(find('.pg-entry').open, false)
  assert.ok(find('.pg-entry [data-place="port"]'))
})

test('indeks, nazwy miejsc i publikacji, fakty oraz treść są renderowane jako tekst', async t => {
  const data = structuredClone(sample)
  const html = '"><img src=x onerror="alert(1)">'
  data.places[1].name = html
  data.places[1].aliases = [html]
  data.sources[0].title = html
  Object.assign(data.topics[0], { title: html, summary: '**' + html + '**', facts: { [html]: html } })
  const { ctx, find } = setup(t, data)
  openPlaces(ctx, { id: 'port', query: html })
  await setImmediate()
  assert.equal(find('[data-filter-places]').value, html)
  assert.equal(find('.pg-title h2').textContent, html)
  assert.equal(find('.pg-entry p:last-of-type strong').textContent, html)
  assert.equal(find('dialog img, dialog [onerror]'), null)
})

test('połączenie i odłączenie miejsca zachowuje kartę, mapę, pozycję i notatkę MG', async t => {
  const { start, find, click, entry } = setup(t)
  start()
  click('[data-feature=m1]')
  click('[data-at=link-place]')
  await setImmediate()
  click('[data-attach-place]')
  await setImmediate()
  assert.deepEqual(entry().markers[1], { ...map.markers[1], placeId: 'latarnia' })
  click('[data-at=read-place]')
  await setImmediate()
  assert.equal(find('.pg-title h2').textContent, 'Latarnia')
  assert.match(find('.pg-main [data-card="wieza"]').textContent, /Kamienna wieża/)
  click('[data-jump]')
  assert.match(find('.atlas-selected').textContent, /Schowek w murze/)
  click('[data-at=unlink-place]')
  click('dialog [data-ok]')
  await setImmediate()
  assert.deepEqual(entry().markers, map.markers)
})

test('filtr planszy nie pokazuje miejsc z innej ilustracji, lecz spis może do niej przełączyć', async t => {
  const { start, find, click } = setup(t)
  start()
  click('[data-at=places]')
  await setImmediate()
  click('[data-only-pins]')
  assert.equal(find('.pg-count').textContent, '1 z 4 miejsc')
  assert.ok(find('.pg-list [data-place=zatoka]'))
  click('[data-only-pins]')
  click('.pg-list [data-place=port]')
  click('[data-jump]')
  assert.equal(find('[data-board]').value, '1')
  assert.match(find('.atlas-selected').textContent, /Stara Przystań/)
})

test('długa legenda wczytuje się partiami i przeszukuje także niewyświetlone miejsca', t => {
  const { start, find, click, entry } = setup(t)
  for(let i=0;i<93;i++)entry().markers.push({file:coast,x:.43,y:.52,label:'Karczma '+i})
  start()
  assert.equal(document.querySelectorAll('[data-find]').length,40)
  click('[data-at=more]')
  assert.equal(document.querySelectorAll('[data-find]').length,80)
  const row=find('[data-find=m71]')
  click('[data-find=m71]')
  assert.equal(find('[data-find=m71]'),row)
  assert.equal(row.getAttribute('aria-pressed'),'true')
  const search=find('.atlas-side input')
  search.value='karczma 92'
  search.dispatchEvent(new window.Event('input'))
  click('[data-find=m95]')
  assert.equal(find('[data-at=more]'),null)
  assert.match(find('.atlas-selected').textContent,/Karczma 92/)
})

test('wybranie miejsca ze spisu rozpoczyna szkic, a powiązanie zapisuje się po zatwierdzeniu pinezki', async t => {
  const { start, find, click, entry } = setup(t)
  start()
  click('[data-at=places]')
  await setImmediate()
  click('.pg-list [data-place=las]')
  click('[data-mark-place]')
  const frame = find('.mapframe')
  frame.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 200 })
  frame.dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 120, clientY: 100 }))
  assert.equal(find('dialog [name=label]').value, 'Las')
  assert.equal(entry().markers.length, 3)
  find('dialog [name=note]').value = 'Zwiadowcy'
  click('dialog [type=submit]')
  await setImmediate()
  const pin = entry().markers[3]
  assert.deepEqual([pin.file, pin.placeId, pin.note, pin.x, pin.y], [coast, 'las', 'Zwiadowcy', .3, .5])
  assert.deepEqual(entry().markers.slice(0, 3), map.markers)
})
