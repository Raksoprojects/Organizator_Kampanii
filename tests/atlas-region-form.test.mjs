import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { editFeature } from '../public/atlas-forms.js'

const region = {
  id: 'r1', file: '4'.repeat(64) + '.png', kind: 'region',
  points: [{ x: 0, y: 0 }, { x: .6, y: .9 }, { x: 0, y: .8 }],
}

function setup(t, feature = region, existing = false, markers = []) {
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
  const map = { id: 'mapa', kind: 'mapa', title: 'Rzeka', markers }
  const entries = [map, { id: 'port', kind: 'lokacja', title: 'Port Rzeczny', aliases: ['Przystań'] },
    { id: 's1', kind: 'sesja', title: 'Sesja 1' }, { id: 'w1', kind: 'wydarzenie', title: 'Wyprawa' }]
  const ctx = { entries, index: { byId: new Map(entries.map(e => [e.id, e])) } }
  const writes = []
  const dialog = editFeature(ctx, map, feature, {
    isRoute: !!feature.points, existing, layers: ['Dzielnice'],
    onSave: next => writes.push(next), onDelete: () => writes.push(null),
  })
  const form = dialog.querySelector('form')
  return {
    dialog, writes, fields: form.elements, preview: form.querySelector('polygon'),
    input(field, value) {
      field.value = value
      field.dispatchEvent(new window.Event('input', { bubbles: true }))
    },
    async save() { form.requestSubmit(); await setImmediate() },
  }
}

test('obszar podgląda styl na żywo, wyszukuje kartę i przyjmuje jej nazwę bez utraty granic', async t => {
  const { dialog, fields, input, preview, writes, save } = setup(t)
  assert.equal(dialog.getAttribute('aria-label'), 'Dodaj obszar')
  assert.equal(fields.symbol, undefined)
  assert.equal(fields.stage, undefined)
  assert.equal(fields.opacity.valueAsNumber, 25)
  assert.equal(preview.getAttribute('fill-opacity'), '0.25')
  await save()
  assert.deepEqual(writes, [])
  assert.match(dialog.querySelector('[role=alert]').textContent, /wybierz kartę/)
  input(fields.search, 'przystan')
  assert.equal(fields.target.options.length, 2)
  fields.target.value = 'port'
  input(fields.search, 'Góry')
  assert.equal(fields.target.value, 'port')
  input(fields.color, '#aa4411')
  input(fields.fill, '#ccee99')
  input(fields.opacity, '70')
  fields.note.value = '  Patrole nocne  '
  fields.layer.value = 'Dzielnice'
  assert.equal(preview.getAttribute('stroke'), '#aa4411')
  assert.equal(preview.getAttribute('fill'), '#ccee99')
  assert.equal(preview.getAttribute('fill-opacity'), '0.7')
  assert.equal(fields.opacity.getAttribute('aria-valuetext'), '70%')
  await save()
  assert.deepEqual(writes, [{
    ...region, label: 'Port Rzeczny', target: 'port', color: '#aa4411', fill: '#ccee99',
    opacity: 70, note: 'Patrole nocne', layer: 'Dzielnice',
  }])
})

test('edycja obszaru zachowuje powiązanie z niedostępną kartą i pilnuje granic krycia', async t => {
  const old = { ...region, label: 'Magazyny', target: 'zniknęła', color: '#abcdef', fill: '#aabbcc', opacity: 73 }
  const { fields, writes, save, input, preview } = setup(t, old, true)
  assert.equal(fields.target.value, old.target)
  assert.equal(preview.getAttribute('fill-opacity'), '0.73')
  input(fields.opacity, '1')
  assert.equal(fields.opacity.valueAsNumber, 5)
  input(fields.opacity, '100')
  assert.equal(fields.opacity.valueAsNumber, 80)
  await save()
  assert.deepEqual(writes, [{ ...old, opacity: 80, layer: '', note: '' }])
})

test('usunięcie obszaru wymaga potwierdzenia, nie usuwa powiązanej karty', async t => {
  const { dialog, writes } = setup(t, { ...region, label: 'Port <b>1</b>', target: 'port' }, true)
  const remove = dialog.querySelector('[data-remove]')
  assert.equal(remove.textContent, 'Usuń obszar')
  remove.click()
  const check = document.querySelector('dialog:not(.atlas-form)')
  assert.match(check.querySelector('p').textContent, /Port <b>1<\/b>.*pozostanie w bibliotece/)
  assert.equal(check.querySelector('b'), null)
  check.querySelector('[data-cancel]').click()
  assert.deepEqual(writes, [])
  remove.click()
  document.querySelector('[data-ok]').click()
  await setImmediate()
  assert.deepEqual(writes, [null])
})

test('prosta trasa bez stanu i powiązania zachowuje dotychczasowy format', async t => {
  const route = { file: region.file, id: 'szlak', points: region.points, label: 'Nabrzeże' }
  const { fields, writes, save, dialog } = setup(t, route, true)
  assert.equal(dialog.getAttribute('aria-label'), 'Edytuj trasę')
  for (const key of ['symbol', 'fill', 'opacity', 'mapTarget']) assert.equal(fields[key], undefined)
  assert.equal(fields.target.value, '')
  assert.equal(fields.stage.value, '')
  await save()
  assert.deepEqual(writes, [{ ...route, layer: '', color: '#ad4b2d', note: '' }])
})

test('planowana trasa może przyjąć nazwę powiązanego wydarzenia', async t => {
  const route = { file: region.file, id: 'szlak', points: region.points }
  const { fields, writes, save, input } = setup(t, route)
  fields.stage.value = 'planned'
  input(fields.search, 'wyprawa')
  fields.target.value = 'w1'
  input(fields.search, 'inna')
  await save()
  assert.deepEqual(writes, [{ ...route, layer: '', color: '#ad4b2d', note: '',
    stage: 'planned', target: 'w1', label: 'Wyprawa' }])
})

test('po przebyciu trasy MG może powiązać ją z sesją bez zmiany nazwy i punktów', async t => {
  const route = { file: region.file, id: 'szlak', points: region.points, label: 'Trakt', stage: 'planned', target: 'w1' }
  const { fields, writes, save } = setup(t, route, true)
  assert.equal(fields.stage.value, 'planned')
  assert.equal(fields.target.value, 'w1')
  fields.stage.value = 'travelled'
  fields.target.value = 's1'
  await save()
  assert.deepEqual(writes, [{ ...route, layer: '', color: '#ad4b2d', note: '', stage: 'travelled', target: 's1' }])
})

test('usunięcie stanu i odnośnika z trasy usuwa pola dopiero po zapisie', async t => {
  const route = { file: region.file, id: 'szlak', points: region.points, label: 'Trakt' }
  const old = { ...route, stage: 'travelled', target: 's1' }
  const { fields, writes, save } = setup(t, old, true)
  assert.equal(fields.stage.value, 'travelled')
  fields.stage.value = ''
  assert.equal(window.dispatchEvent(new window.Event('beforeunload', { cancelable: true })), false)
  fields.target.value = ''
  await save()
  assert.deepEqual(writes, [{ ...route, layer: '', color: '#ad4b2d', note: '' }])
  assert.equal(old.stage, 'travelled')
  assert.equal(old.target, 's1')
})

const party = { file: region.file, label: 'Straż', x: .3, y: .6, symbol: 'party' }
test('na planszy z drużyną formularz blokuje zmianę innej pinezki w drugą drużynę', async t => {
  const pin = { ...party, symbol: 'pin', x: .7 }
  const { fields, dialog, writes, save } = setup(t, pin, true, [pin, party])
  assert.equal(fields.stage, undefined)
  assert.ok(fields.symbol.querySelector('[value=party]').disabled)
  fields.symbol.value = 'party'
  await save()
  assert.deepEqual(writes, [])
  assert.match(dialog.querySelector('[role=alert]').textContent, /Drużyna jest już/)
  fields.symbol.value = 'hero'
  await save()
  assert.equal(writes[0].symbol, 'hero')
})

test('istniejącą drużynę można edytować na bieżącej planszy', async t => {
  const { fields, writes, save } = setup(t, party, true, [party])
  assert.equal(fields.symbol.querySelector('[value=party]').disabled, false)
  fields.note.value = 'Powrót o świcie'
  await save()
  assert.equal(writes[0].symbol, 'party')
  assert.equal(writes[0].note, 'Powrót o świcie')
})

test('drużyna na sąsiedniej planszy nie blokuje dodania drużyny na bieżącej', async t => {
  const { fields, writes, save } = setup(t, party, false, [{ ...party, file: 'a'.repeat(64) + '.jpg' }])
  assert.equal(fields.symbol.querySelector('[value=party]').disabled, false)
  await save()
  assert.equal(writes[0].symbol, 'party')
})
