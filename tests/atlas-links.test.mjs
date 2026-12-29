import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import markdownit from 'markdown-it'
import { createIndex } from '../public/links.js'
import { esc, icon } from '../public/common.js'
import { showEntry } from '../public/detail.js'
import { editor } from '../public/editor.js'

const port = {id: 'port', title: 'Port', kind: 'lokacja'}
const first = '1'.repeat(64) + '.png', second = '2'.repeat(64) + '.jpg'
const district = {file: first, caption: 'Dzielnica'}, docks = {file: second, caption: 'Nabrzeże'}
const map = {id: 'atlas', kind: 'mapa', title: 'Okolica', images: [district, docks]}
const pin = {file: first, label: 'Brama', target: port.id, x: .3, y: .2}
const region = {kind: 'region', id: 'basin', file: second, label: 'Basen portowy', layer: 'Doki', target: port.id,
  points: [{x: .1, y: .3}, {x: .5, y: .2}, {x: .6, y: .8}], note: 'Tajny przemyt'}

function setup(t, entries) {
  const {window} = new JSDOM('<main></main>')
  window.markdownit = markdownit
  window.lucide = {createIcons() {}}
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  for (const key of ['window', 'document']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    globalThis[key] = window[key]
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key])
  }
  t.after(() => window.close())
  const ctx = {scope: 'world', entries, index: createIndex(entries), esc, icon, atlas: t.mock.fn(), toast: t.mock.fn()}
  const find = selector => window.document.querySelector(selector)
  return {ctx, find, show: e => showEntry(find('main'), e, ctx)}
}

test('karta otwiera pinezkę według jej indeksu na całej mapie, również na drugiej planszy', t => {
  const source = {...map, markers: [pin, {...pin, target: ''}, {
    ...pin, file: second, label: 'Magazyn', layer: 'Doki', note: 'Tajny skład'
  }]}
  const {ctx, show, find} = setup(t, [port, source])
  show(port)
  const list = find('.ed-map-links')
  assert.ok(list.closest('details').open)
  assert.equal(list.children.length, 2)
  assert.match(list.textContent, /Okolica · Nabrzeże · Doki/)
  assert.doesNotMatch(list.textContent, /Tajny skład/)
  assert.ok(!find('.ed-reader .ed-map-links'))
  assert.ok(!find('.ed-map-links [data-share]'))
  list.firstElementChild.click()
  list.lastElementChild.click()
  assert.deepEqual(ctx.atlas.mock.calls.map(c => c.arguments), [[source, 0], [source, 2]])
  source.deleted = true
  list.firstElementChild.click()
  assert.equal(ctx.atlas.mock.callCount(), 2)
  assert.equal(ctx.toast.mock.callCount(), 1)
  show(port)
  assert.equal(find('.ed-map-links'), null)
})

test('obszar bez pinezki łączy mapę z kartą i wraca na właściwą planszę po zmianie kolejności tras', t => {
  const source = {...map, meta: {tylko_mg: true}, mapRoutes: [{file: first, id: 'road'}, region]}
  const {ctx, show, find} = setup(t, [port, source])
  assert.deepEqual([...ctx.index.links.get(source.id)], [port.id])
  assert.deepEqual([...ctx.index.backlinks.get(port.id)], [source.id])
  show(source)
  assert.ok(find('.ed-links [data-entry="port"][data-out="true"]'))
  show(port)
  assert.ok(find('.ed-links [data-entry="atlas"][data-in="true"]'))
  const list = find('.ed-map-links')
  assert.equal(list.closest('details').open, false)
  assert.match(list.closest('details').textContent, /Obszary na mapach · 1/)
  assert.match(list.textContent, /Basen portowyObszar · Okolica · Nabrzeże · Doki/)
  assert.doesNotMatch(list.textContent, /Tajny przemyt/)
  const open = list.querySelector('[data-region]')
  open.click()
  source.mapRoutes.reverse()
  open.click()
  assert.deepEqual(ctx.atlas.mock.calls.map(c => c.arguments), [[source, undefined, 1], [source, undefined, 0]])
  source.mapRoutes.shift()
  open.click()
  assert.equal(ctx.atlas.mock.callCount(), 2)
  assert.equal(ctx.toast.mock.callCount(), 1)
})

test('lista oznaczeń odróżnia pinezkę i obszar tej samej karty, pomija obce plansze i trasy bez celu', t => {
  const source = {...map, markers: [pin], mapRoutes: [
    {...region, id: 'other', file: 'brak.png'}, {...region, id: 'road', kind: undefined, target: ''}, {...region, label: '<b>Basen</b>'}
  ]}
  const {ctx, show, find} = setup(t, [port, source])
  show(port)
  const list = find('.ed-map-links')
  assert.equal(list.children.length, 2)
  assert.match(list.closest('details').textContent, /Pinezki i obszary · 2/)
  assert.equal(list.querySelector('b'), null)
  assert.match(list.textContent, /<b>Basen<\/b>/)
  list.firstElementChild.click()
  list.lastElementChild.click()
  assert.deepEqual(ctx.atlas.mock.calls.map(c => c.arguments), [[source, 0], [source, undefined, 2]])
})

test('trasy otwierają się z sesji i wydarzenia po ID, nawet po zmianie kolejności oznaczeń', t => {
  const session = {id: 's1', kind: 'sesja', title: 'Pierwsza przeprawa'}
  const event = {id: 'e1', kind: 'wydarzenie', title: 'Zasadzka'}
  const trail = {id: 'trail', file: second, label: 'Przez kanał', note: 'Sekret MG', points: region.points, target: session.id}
  const source = {...map, meta: {tylko_mg: true}, mapRoutes: [
    {...trail, stage: 'travelled'},
    {...region, target: session.id},
    {...trail, id: 'return', label: '<b>Powrót</b>', stage: 'planned', target: event.id},
    {...trail, id: 'other', label: 'Objazd', target: event.id}
  ]}
  const {ctx, show, find} = setup(t, [source, session, event])
  assert.deepEqual([...ctx.index.links.get(source.id)], [session.id, event.id])
  assert.deepEqual([...ctx.index.backlinks.get(event.id)], [source.id])
  show(source)
  assert.ok(find('.ed-links [data-entry="e1"][data-out="true"]'))
  show(session)
  assert.ok(find('.ed-links [data-entry="atlas"][data-in="true"]'))
  const list = find('.ed-map-links')
  assert.equal(list.closest('details').open, false)
  assert.match(list.closest('details').textContent, /Oznaczenia na mapach · 2/)
  assert.match(list.textContent, /Przebyta trasa · Okolica · Nabrzeże/)
  assert.doesNotMatch(list.textContent, /Sekret MG|Planowana/)
  const open = list.querySelector('[data-route="trail"]')
  open.click()
  source.mapRoutes.reverse()
  open.click()
  assert.deepEqual(ctx.atlas.mock.calls.map(c => c.arguments), [[source, undefined, 0], [source, undefined, 3]])
  source.mapRoutes.pop()
  open.click()
  assert.equal(ctx.atlas.mock.callCount(), 2)
  assert.equal(ctx.toast.mock.callCount(), 1)
  show(event)
  const routes = find('.ed-map-links')
  assert.match(routes.closest('details').textContent, /Trasy na mapach · 2/)
  assert.match(routes.textContent, /<b>Powrót<\/b>Planowana trasa · Okolica · Nabrzeże/)
  assert.match(routes.textContent, /ObjazdTrasa · Okolica/)
  assert.equal(routes.querySelector('b'), null)
  const plan = routes.querySelector('[data-route="return"]')
  plan.click()
  assert.deepEqual(ctx.atlas.mock.calls.at(-1).arguments, [source, undefined, 1])
  source.mapRoutes[1].target = ''
  plan.click()
  assert.equal(ctx.atlas.mock.callCount(), 3)
  assert.equal(ctx.toast.mock.callCount(), 2)
})

test('sekret pozostaje zwinięty, nieistniejące plansze i pozostałe linki nie tworzą pinezek', t => {
  const secret = {...port, kind: 'sekret'}
  const source = {...map, markers: [{...pin, label: '<b>Wrota</b>'}]}
  const invalid = {...map, id: 'inne', images: [docks], markers: [pin]}
  const {show, find} = setup(t, [secret, source, invalid, {...map, id: 'link', related: [port.id]}])
  show(secret)
  const list = find('.ed-map-links')
  assert.equal(list.children.length, 1)
  assert.equal(list.closest('details').open, false)
  assert.equal(list.querySelector('b'), null)
  assert.match(list.textContent, /<b>Wrota<\/b>/)
})

test('usunięcie ostatniej kopii obrazu ostrzega o danych tylko tej planszy', async t => {
  const source = {...map, images: [district, district, docks], markers: [pin],
    mapRoutes: [{file: first}, {file: first}, {file: second}], mapScales: [{file: first}]}
  const {ctx, find} = setup(t, [source])
  editor(source, ctx)
  const remove = () => find('.ke-image [data-remove]').click()
  remove()
  assert.equal(find('[data-ok]'), null)
  remove()
  const warning = find('[data-ok]').closest('dialog')
  assert.match(warning.textContent, /1 pinezkę, 2 trasy i skalę/)
  warning.querySelector('[data-cancel]').click()
  assert.equal(find('.ke-images').children.length, 2)
  remove()
  find('[data-ok]').click()
  await Promise.resolve()
  assert.equal(find('.ke-images').children.length, 1)
  remove()
  const last = find('[data-ok]').closest('dialog')
  assert.match(last.textContent, /1 trasę/)
  assert.doesNotMatch(last.textContent, /pinezk|skalę/)
})

test('sama skala również wymaga potwierdzenia usunięcia ilustracji', t => {
  const source = {...map, mapScales: [{file: first}]}
  const {ctx, find} = setup(t, [source])
  editor(source, ctx)
  find('.ke-image [data-remove]').click()
  assert.match(find('[data-ok]').closest('dialog').textContent, /usuniesz też skalę/)
})

test('ostrzeżenie rozróżnia obszary i trasy danej planszy, zachowuje powiązane karty', t => {
  const source = {...map, mapRoutes: [region, {...region, id: 'a', file: first}, {id: 'road', file: first}]}
  const {ctx, find} = setup(t, [source])
  editor(source, ctx)
  find('.ke-image [data-remove]').click()
  assert.match(find('[data-ok]').closest('dialog').textContent, /1 trasę i 1 obszar z tej planszy. Powiązane karty pozostaną/)
})
