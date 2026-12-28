import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { editFeature } from '../public/atlas-forms.js'

const pin = { file: '1'.repeat(64) + '.png', x: .3, y: .5 }
const city = { id: 'city', title: 'Port', kind: 'lokacja', aliases: ['Przystań'] }
const plan = {
  id: 'plan', title: 'Plan portu', aliases: ['Nabrzeże'], kind: 'mapa',
  images: [{ file: '2'.repeat(64) + '.png' }]
}

function setup(t, feature = pin) {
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
  const map = { id: 'world', title: 'Świat', kind: 'mapa', images: [{ file: pin.file }] }
  const entries = [
    map, city, plan,
    { ...plan, id: 'deleted', title: 'Usunięta', deleted: true },
    { ...plan, id: 'empty', title: 'Pusta', images: [] },
    { ...plan, id: 'other', title: 'Podziemia', aliases: [] }
  ]
  const ctx = { entries, index: { byId: new Map(entries.map(e => [e.id, e])) } }
  const writes = []
  const dialog = editFeature(ctx, map, feature, { onSave: next => writes.push(next) })
  const form = dialog.querySelector('form')
  return {
    dialog, writes, fields: form.elements,
    filter(input, query, enter = false) {
      input.value = query
      input.dispatchEvent(new window.Event('input'))
      if (enter) input.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
    },
    async save() { form.requestSubmit(); await setImmediate() }
  }
}

test('niezależne filtry łączą pinezkę z kartą i mapą, bez bieżącej, pustej i usuniętej planszy', async t => {
  const { fields, filter, save, writes } = setup(t)
  assert.deepEqual([...fields.mapTarget.options].map(o => o.value), ['', plan.id, 'other'])
  filter(fields.search, 'przystan', true)
  filter(fields.mapSearch, 'nabrzeze', true)
  filter(fields.mapSearch, 'inne')
  assert.equal(fields.mapTarget.value, plan.id)
  assert.equal(fields.target.value, city.id)
  assert.match(fields.mapTarget.parentElement.querySelector('[role=status]').textContent, /Brak pasujących map/)
  assert.equal(fields.target.parentElement.querySelector('[role=status]').textContent, '')
  await save()
  assert.equal(writes[0].target, city.id)
  assert.equal(writes[0].mapTarget, plan.id)
  assert.equal(writes[0].label, city.title)
})

test('sama mapa wystarcza do automatycznego nadania etykiety, a zmiana celu chroni szkic', async t => {
  const { fields, filter, save, writes } = setup(t)
  const canLeave = () => window.dispatchEvent(new window.Event('beforeunload', { cancelable: true }))
  filter(fields.mapSearch, 'nabrzeze')
  assert.ok(canLeave())
  fields.mapTarget.value = plan.id
  assert.equal(canLeave(), false)
  await save()
  assert.equal(writes[0].target, '')
  assert.equal(writes[0].mapTarget, plan.id)
  assert.equal(writes[0].label, plan.title)
  assert.ok(canLeave())
})

for (const clear of [false, true]) {
  const action = clear ? 'odłączyć' : 'zachować'
  test('MG może ' + action + ' niedostępną mapę bez zmiany odnośnika do karty', async t => {
    const { fields, filter, save, writes } = setup(t, { ...pin, label: city.title, target: city.id, mapTarget: 'deleted' })
    assert.match(fields.mapTarget.selectedOptions[0].textContent, /Mapa niedostępna/)
    if (clear) fields.mapTarget.value = ''
    filter(fields.mapSearch, 'inne')
    await save()
    assert.equal(writes[0].mapTarget, clear ? '' : 'deleted')
    assert.equal(writes[0].target, city.id)
  })
}

test('symbole drużyny i bohatera zachowują wybór narzędzia oraz stary format bez mapTarget', async t => {
  const { fields, dialog, save, writes } = setup(t, { ...pin, symbol: 'party', label: 'Drużyna' })
  const hint = dialog.querySelector('[data-traveller]')
  assert.equal(fields.symbol.value, 'party')
  assert.match(hint.textContent, /Przenieś/)
  fields.symbol.value = 'hero'
  fields.symbol.dispatchEvent(new window.Event('change'))
  assert.match(hint.textContent, /bohatera/)
  await save()
  assert.equal(writes[0].symbol, 'hero')
  assert.equal('mapTarget' in writes[0], false)
})
