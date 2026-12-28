import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { atlas } from '../public/atlas.js'
import { editFeature, editScale } from '../public/atlas-forms.js'

const file = '3'.repeat(64) + '.png'
const pin = { file, label: 'Przystań', x: .3, y: .25, target: 'port' }
const map = { id: 'map', kind: 'mapa', title: 'Wybrzeże', images: [{ file }] }

function setup(t, cards = []) {
  const { window } = new JSDOM('<main></main>')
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
  const entries = [map, ...cards]
  return {
    ctx: { entries, index: { byId: new Map(entries.map(e => [e.id, e])) } },
    find: selector => window.document.querySelector(selector),
    input(field, value) {
      field.value = value
      field.dispatchEvent(new window.Event('input', { bubbles: true }))
    },
    key(field, key, options) {
      field.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }))
    },
    async submit() {
      window.document.querySelector('.atlas-form form').requestSubmit()
      await setImmediate()
    }
  }
}

test('edycja pinezki przez Ctrl+S zachowuje pozycję i wyświetla znaczniki MG jako tekst', async t => {
  const label = 'Brama "A" <b>Wschód</b>'
  const layer = 'Wieże & <u>mury</u>'
  const note = 'Kod <i>trasy</i>\nDruga linia'
  const port = { id: 'port', kind: 'lokacja', title: 'Port <b>nr 2</b>', path: 'Wybrzeże & <u>wyspy</u>' }
  const { ctx, find, key } = setup(t, [port])
  const entry = { ...map, markers: [{ ...pin, label, layer, note }] }
  let saved
  ctx.persist = (previous, patch) => saved = { ...previous, ...patch }
  const view = atlas(entry, ctx, find('main'), 'm0')
  assert.equal(find('.atlas-tag').textContent, label)
  assert.equal(find('.atlas-selected p').textContent, note)
  find('[data-at=edit]').click()
  const fields = find('.atlas-form form').elements
  assert.equal(fields.label.value, label)
  assert.equal(fields.note.value, note)
  assert.equal(find('.atlas-form datalist option').value, layer)
  assert.equal(fields.target.selectedOptions[0].textContent, port.title + ' · Lokacja · ' + port.path)
  find('[data-remove]').click()
  assert.ok(find('dialog:not(.atlas-form) p').textContent.includes(label))
  assert.equal(find('dialog b,dialog u,dialog i:not([data-lucide])'), null)
  find('dialog:not(.atlas-form) [data-cancel]').click()
  fields.color.value = '#ff8811'
  fields.symbol.value = 'fort'
  fields.note.value = '  ' + note + '  '
  key(fields.note, 's', { ctrlKey: true })
  await setImmediate()
  assert.deepEqual(saved.markers, [{ ...pin, label, layer, note, color: '#ff8811', symbol: 'fort' }])
  assert.equal(find('.atlas-form'), null)
  assert.equal(find('.atlas-selected p').textContent, note)
  assert.equal(find('.atlas-selected b,.atlas-selected i:not([data-lucide])'), null)
  view.stop()
})

test('niedostępny cel pozostaje przy edycji aż MG jawnie usunie powiązanie', async t => {
  const { ctx, find, input, submit } = setup(t, [{ id: 'port', title: 'Port', kind: 'lokacja', deleted: true }])
  const saved = []
  for (const remove of [false, true]) {
    editFeature(ctx, map, pin, { existing: true, onSave: next => saved.push(next) })
    const { target, search, label } = find('form').elements
    assert.match(target.selectedOptions[0].textContent, /niedostępna/)
    if (remove) target.value = ''
    input(search, 'Nieznane miasto')
    input(search, '')
    label.value = 'Przystań zachodnia'
    await submit()
  }
  assert.deepEqual(saved.map(item => item.target), ['port', ''])
})

test('filtr ponad 60 kart wyszukuje po aliasie i ścieżce bez polskich znaków, Enter wybiera jedyny wynik', async t => {
  const cards = Array.from({ length: 68 }, (_, i) => ({ id: 'a' + i, title: 'Baszta ' + i, kind: 'lokacja' }))
  cards.push({ id: 'port', title: 'Żuraw', kind: 'lokacja', aliases: ['Dźwig'], path: 'Ładownia/Żuraw' })
  const { ctx, find, key, input, submit } = setup(t, cards)
  let saved
  editFeature(ctx, map, pin, { existing: true, onSave: next => { saved = next } })
  const { target, search, label } = find('form').elements
  assert.match(find('[role=status]').textContent, /60 z 69/)
  assert.equal(target.value, 'port')
  target.value = ''
  input(search, 'baszta')
  key(search, 'Enter')
  assert.equal(target.value, '')
  input(search, 'dzwig ladownia')
  assert.equal(target.value, '')
  key(search, 'Enter')
  assert.equal(target.value, 'port')
  label.value = ''
  await submit()
  assert.equal(saved.label, 'Żuraw')
  assert.equal(saved.target, 'port')
})

test('walidacja skali blokuje błędne liczby i pustą jednostkę, a przecinek aktualizuje podgląd', async t => {
  const { find, input, submit } = setup(t)
  const saved = []
  editScale({ file }, { width: .25, onSave: next => saved.push(next) })
  const { distance, unit } = find('form').elements
  for (const value of ['', '0', '-1', 'Infinity', '1e10', '7,3.8']) {
    input(distance, value)
    await submit()
    assert.match(find('[role=alert]').textContent, /większą od zera/)
  }
  input(distance, '3,25')
  input(unit, ' ')
  await submit()
  assert.match(find('[role=alert]').textContent, /jednostkę/)
  input(unit, 'mile')
  assert.match(find('[role=status]').textContent, /13 mile/)
  await submit()
  assert.deepEqual(saved, [{ file, perWidth: 13, unit: 'mile' }])
})

test('ponowny zapis istniejącej skali nie zaokrągla pomiaru do wartości wyświetlanej w polu', async t => {
  const { submit } = setup(t)
  const original = { file, perWidth: 1 / 7, unit: 'km' }
  let saved
  editScale(original, { width: .08, onSave: next => { saved = next } })
  await submit()
  assert.deepEqual(saved, original)
})

test('krzyżyk, Anuluj, Escape i wyjście ze strony chronią szkice pinezki, trasy i skali', async t => {
  const { ctx, find } = setup(t)
  const onSave = () => assert.fail('Odrzucenie szkicu nie powinno go zapisywać')
  const unload = () => window.dispatchEvent(new window.Event('beforeunload', { cancelable: true }))
  const cases = [
    [() => editFeature(ctx, map, pin, { existing: true, onSave }), 'symbol', 'fort', '[data-close]'],
    [() => editFeature(ctx, map, { label: 'Szlak', file }, { isRoute: true, onSave }), 'note', 'Most', '[data-cancel]'],
    [() => editScale({ file }, { onSave }), 'distance', '2,5', 'Escape']
  ]
  for (const [open, field, value, exit] of cases) {
    const d = open()
    const dismiss = () => exit === 'Escape' ?
      d.dispatchEvent(new window.Event('cancel', { cancelable: true })) : d.querySelector(exit).click()
    assert.ok(unload())
    d.querySelector('form').elements[field].value = value
    assert.equal(unload(), false)
    dismiss()
    assert.ok(d.open)
    find('dialog:not(.atlas-form) [data-cancel]').click()
    assert.ok(d.open)
    assert.equal(d.querySelector('form').elements[field].value, value)
    dismiss()
    find('[data-ok]').click()
    await setImmediate()
    assert.equal(find('dialog'), null)
    assert.ok(unload())
  }
})

test('sam filtr, przywrócenie początkowej wartości i udany zapis nie wymagają potwierdzenia', async t => {
  const { ctx, input, find, submit } = setup(t)
  const d = editFeature(ctx, map, pin, { existing: true, onSave() {} })
  const { search, layer } = find('form').elements
  input(search, 'zbędny filtr')
  input(layer, 'Miejsca')
  input(layer, '')
  d.querySelector('[data-close]').click()
  assert.equal(find('dialog'), null)
  editScale({ file }, { onSave() {} })
  input(find('[name=distance]'), '2,5')
  await submit()
  assert.equal(find('dialog'), null)
  assert.ok(window.dispatchEvent(new window.Event('beforeunload', { cancelable: true })))
})
