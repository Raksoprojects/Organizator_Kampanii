import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { editFeature } from '../public/atlas-forms.js'

const region = {
  id: 'r1', file: '4'.repeat(64) + '.png', kind: 'region',
  points: [{ x: 0, y: 0 }, { x: .6, y: .9 }, { x: 0, y: .8 }],
}

function setup(t, feature = region, existing = false) {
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
  const map = { id: 'mapa', kind: 'mapa', title: 'Rzeka' }
  const entries = [map, { id: 'port', kind: 'lokacja', title: 'Port Rzeczny', aliases: ['Przystań'] }]
  const ctx = { entries, index: { byId: new Map(entries.map(e => [e.id, e])) } }
  const writes = []
  const dialog = editFeature(ctx, map, feature, {
    isRoute: true, existing, layers: ['Dzielnice'],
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

test('prosta trasa zachowuje formularz bez pól obszaru i bez celu', async t => {
  const route = { file: region.file, id: 'szlak', points: region.points, label: 'Nabrzeże' }
  const { fields, writes, save, dialog } = setup(t, route, true)
  assert.equal(dialog.getAttribute('aria-label'), 'Edytuj trasę')
  for (const key of ['target', 'symbol', 'fill', 'opacity']) assert.equal(fields[key], undefined)
  await save()
  assert.deepEqual(writes, [{ ...route, layer: '', color: '#ad4b2d', note: '' }])
})
