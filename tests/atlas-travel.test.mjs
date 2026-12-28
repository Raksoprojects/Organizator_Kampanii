import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { planTravel, routesFor, travelTime } from '../public/atlas-travel.js'

const from = 'Łączki', to = 'Biały Bród', third = 'Ptasia Skała'
const measurement = { from, to, points: 2, distance: 45, unit: 'km' }
const road = { from, to, type: 'road', miles: 56, page: 7, via: 'Przez wzgórza' }
const ferry = { from, to, type: 'river', miles: 71, page: 9, via: 'Z nurtem' }
const back = { ...road, from: to, to: from, miles: 62, via: 'Objazd' }
const routes = [ferry, road, back, { ...road, to: third, miles: 12 }]
const walking = {
  name: 'Pieszo', type: 'road',
  mi: [[20, 28], [14, 20], [7, 10]], km: [[32, 45], [22, 32], [11, 16]]
}
const speeds = [walking, { ...walking, name: 'Prom', type: 'river' }]

test('dopasowanie odróżnia własny dystans powrotny od wpisu odczytanego w przeciwnym kierunku', () => {
  assert.deepEqual(routesFor(routes, '  laczki ', 'bialy BROD'), [road, ferry])
  assert.deepEqual(routesFor(routes, to, from), [back, { ...ferry, reverse: true }])
  assert.equal(ferry.reverse, undefined)
  assert.deepEqual(routesFor(routes, from, ''), [])
  assert.deepEqual(routesFor(routes, from, 'Laczki'), [])
  assert.deepEqual(routesFor(routes, to, third), [])
})

test('warianty dla tej samej pary zachowują własne odległości i kolejność w obrębie środka transportu', () => {
  const detour = { ...road, via: 'Przez stary most', miles: 63 }
  const variants = [ferry, road, detour]
  assert.deepEqual(routesFor(variants, from, to), [road, detour, ferry])
  assert.deepEqual(routesFor(variants, to, from).map(r => [r.miles, r.reverse]), [[56, true], [63, true], [71, true]])
})

test('czas podróży dobiera jednostkę tabeli, warunki i zaokrągla oba krańce przedziału w górę', () => {
  assert.deepEqual(travelTime(56, 'mi imp.', walking, 0), { fast: 2, slow: 3, range: [20, 28], unit: 'mi' })
  assert.deepEqual(travelTime(56, 'mile', walking, 1), { fast: 3, slow: 4, range: [14, 20], unit: 'mi' })
  assert.deepEqual(travelTime(56, 'mil', walking, 2), { fast: 6, slow: 8, range: [7, 10], unit: 'mi' })
  assert.deepEqual(travelTime(45_000, 'm', walking, 1), { fast: 2, slow: 3, range: [22, 32], unit: 'km' })
  assert.deepEqual(travelTime(45, ' KM ', walking, 1), travelTime(45_000, 'm', walking, 1))
  assert.deepEqual(travelTime(2, 'mi', walking, 2), { fast: 1, slow: 1, range: [7, 10], unit: 'mi' })
})

test('brak poprawnego dystansu, jednostki lub zakresu prędkości uniemożliwia podanie czasu', () => {
  for (const n of [0, -1, NaN, Infinity]) assert.equal(travelTime(n, 'mi', walking, 1), null)
  assert.equal(travelTime(10, 'pola', walking, 1), null)
  assert.equal(travelTime(10, 'mi', walking, 3), null)
  for (const range of [null, [], [12], [8, 0], [NaN, 5], '12']) {
    assert.equal(travelTime(10, 'mi', { mi: [range] }, 0), null)
  }
})

async function openPlanner(t, data = { routes, speeds }, measure = measurement) {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  for (const key of ['window', 'document']) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key)
    globalThis[key] = window[key]
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : delete globalThis[key])
  }
  t.after(() => window.close())
  const requests = []
  await planTravel({ api: async path => {
    requests.push(path)
    if (data instanceof Error) throw data
    return data
  } }, measure)
  assert.deepEqual(requests, ['/api/travel'])
  const find = selector => window.document.querySelector(selector)
  const field = name => find('[name=' + name + ']')
  const choose = (name, value) => {
    const select = field(name)
    select.value = String(value)
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
  }
  return { find, field, choose, variants: () => [...field('variant').options].map(option => option.textContent) }
}

test('dwie pinezki wybierają miejscowości, a wariant, środek transportu i warunki aktualizują wynik', async t => {
  const { find, field, choose, variants } = await openPlanner(t)
  assert.equal(field('from').value, from)
  assert.equal(field('to').value, to)
  assert.match(find('.journey-map').textContent, /W linii prostej/)
  assert.deepEqual(variants(), ['Droga · 56 mi', 'Rzeka · 71 mi', 'Szacunek z mapy · 45 km'])
  assert.equal(field('vehicle').selectedOptions[0].textContent, 'Pieszo')
  assert.equal(find('.journey-duration strong').textContent, '3–4 dni')
  choose('condition', 2)
  assert.equal(find('.journey-duration strong').textContent, '6–8 dni')
  choose('variant', 1)
  assert.equal(field('vehicle').selectedOptions[0].textContent, 'Prom')
  assert.match(find('[data-details]').textContent, /Z nurtem/)
  choose('variant', 2)
  assert.equal(find('.journey-duration strong').textContent, '2–3 dni')
  assert.match(find('.journey-duration').textContent, /km dziennie/)
  find('[data-end]').click()
  assert.equal(find('dialog'), null)
})

test('zamiana kierunku zachowuje pomiar, zmiana celu unieważnia go do przywrócenia pierwotnej pary', async t => {
  const { find, field, choose, variants } = await openPlanner(t)
  find('[data-swap]').click()
  assert.equal(field('from').value, to)
  assert.equal(field('to').value, from)
  assert.deepEqual(variants(), ['Droga · 62 mi', 'Rzeka · 71 mi', 'Szacunek z mapy · 45 km'])
  choose('variant', 1)
  assert.match(find('.journey-warn').textContent, /przeciwnego kierunku/)
  assert.match(find('[data-details]').textContent, /Z nurtem/)
  choose('to', third)
  assert.ok(find('.journey-map').hidden)
  assert.equal(field('variant'), null)
  assert.equal(find('.journey-duration'), null)
  choose('from', from)
  assert.deepEqual(variants(), ['Droga · 12 mi'])
  assert.equal(find('.journey-duration strong').textContent, '1 dzień')
  choose('to', to)
  assert.equal(find('.journey-map').hidden, false)
  assert.match(variants().at(-1), /45 km/)
})

test('pomiar z zakrętami ma własny dystans niezależnie od kierunku, a zmianie pary odpowiada wpis tabeli', async t => {
  const { find, choose, variants } = await openPlanner(t, { routes, speeds }, { ...measurement, points: 4 })
  assert.match(find('.journey-map').textContent, /Po wyznaczonej trasie/)
  assert.deepEqual(variants(), ['Szacunek z mapy · 45 km'])
  assert.match(find('.journey-route h3').textContent, /27,96 mi/)
  find('[data-swap]').click()
  assert.deepEqual(variants(), ['Szacunek z mapy · 45 km'])
  choose('from', third)
  assert.deepEqual(variants(), ['Droga · 12 mi'])
  assert.ok(find('.journey-map').hidden)
})

test('bez kalibracji dwie pinezki nadal wybierają odpowiednie warianty tabeli', async t => {
  const { find, variants } = await openPlanner(t, { routes, speeds }, { from, to, points: 2 })
  assert.match(find('.journey-map').textContent, /Brak skali/)
  assert.deepEqual(variants(), ['Droga · 56 mi', 'Rzeka · 71 mi'])
})

test('pomiar z nazwami dwóch pinezek działa także przy pustej tabeli odległości', async t => {
  const { find, variants } = await openPlanner(t, { routes: [], speeds })
  assert.deepEqual(variants(), ['Szacunek z mapy · 45 km'])
  assert.equal(find('.journey-duration strong').textContent, '2–3 dni')
})

test('nazwy miejsc, opis, ostrzeżenia i jednostki nie tworzą HTML w dialogu', async t => {
  const name = 'Port <img src=x>', via = '<b>Przewóz</b>', warning = '<em>Brak mostu</em>'
  const { find, field, choose } = await openPlanner(t, {
    routes: [{ ...road, from: name, via, warning }], speeds: [{ ...walking, name: '<strong>Wóz</strong>' }]
  }, { ...measurement, from: name, unit: '<i>km</i>' })
  assert.equal(field('from').value, name)
  assert.ok(find('[data-details]').textContent.includes(via))
  assert.equal(find('.journey-warn').textContent, warning)
  assert.equal(field('vehicle').selectedOptions[0].textContent, '<strong>Wóz</strong>')
  assert.equal(find('.journey img,.journey em,.journey b,.journey i:not([data-lucide])'), null)
  choose('variant', 1)
  assert.ok(find('.journey-route h3').textContent.includes('<i>km</i>'))
  assert.equal(find('.journey-route i'), null)
})

test('odrzucone żądanie API zostawia pomiar i możliwość powrotu do mapy', async t => {
  const { find } = await openPlanner(t, new Error('Błąd połączenia'))
  assert.match(find('.journey').textContent, /Nie udało się/)
  assert.match(find('.journey-map').textContent, /45 km/)
  find('[data-end]').click()
  assert.equal(find('dialog'), null)
})

for (const [description, data] of [
  ['niepoprawny format tabel', { routes: {}, speeds: 1 }],
  ['uszkodzone wiersze', { routes: [null, road], speeds: [null, walking] }]
]) {
  test('dialog podróży toleruje ' + description, async t => {
    const { find } = await openPlanner(t, data)
    assert.match(find('.journey-map').textContent, /45 km/)
    find('[data-end]').click()
    assert.equal(find('dialog'), null)
  })
}
