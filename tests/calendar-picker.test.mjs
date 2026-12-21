import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { bindDateFields, dateFields } from '../public/calendar-picker.js'
import { toDay } from '../public/calendar-ki.js'
import { editor } from '../public/editor.js'

test('pola KI obsługują wszystkie dni roku, święta i zmianę długości miesiąca', t => {
  const initial = toDay(1, 1, 0)
  const { window } = new JSDOM(`<form>${dateFields(initial)}</form>`)
  t.after(() => window.close())
  const form = window.document.querySelector('form')
  const { year, month, day } = form.elements
  const read = bindDateFields(form, initial)
  const changeMonth = m => {
    month.value = m
    month.dispatchEvent(new window.Event('change'))
  }
  assert.equal(read(), 400)
  assert.equal(day.selectedOptions[0].textContent, 'Dzień Wiedźm (Hexentag)')
  assert.equal(month.options.length, 12)
  changeMonth(2)
  assert.equal(day.value, '1')
  day.value = 33
  changeMonth(7)
  assert.equal(day.value, '32')
  let next = 400
  for (let m = 1; m <= 12; m++) {
    changeMonth(m)
    for (const option of day.options) {
      day.value = option.value
      assert.equal(read(), next++)
    }
  }
  assert.equal(next, 800)
  year.value = 9999
  assert.equal(read(), 3999999)
  for (const bad of ['', 0, 1.5, 10000]) {
    year.value = bad
    assert.throws(read, /9999/)
  }
  year.value = 2512
  day.value = ''
  assert.throws(read, /dzień/)
})

test('edytor zachowuje opis czasu do potwierdzenia i proponuje datę pola, kalendarza lub sesji', t => {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const original = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  t.after(() => {
    window.close()
    for (const [k, v] of Object.entries(original)) {
      if (v === undefined) delete globalThis[k]
      else globalThis[k] = v
    }
  })
  const session = { kind: 'sesja', status: 'rozegrana' }
  const ctx = { calendarDay: toDay(2518, 3, 0), entries: [
    { ...session, id: 'a', order: 2, date: '4–6 Erntezeit 2517 KI' },
    { ...session, id: 'b', order: 1, date: '8 Brauzeit 2516 KI' },
    { ...session, id: 'c', order: 3, status: 'planowana', date: '7 Erntezeit 2517 KI' }
  ] }
  const d = editor({ kind: 'wydarzenie', date: 'Po bitwie' }, ctx)
  const date = d.querySelector('[name=date]')
  const events = []
  for (const name of ['input', 'change']) d.addEventListener(name, e => events.push(e.type))
  const open = () => {
    d.querySelector('[data-pick-date]').click()
    return document.querySelector('.ki-picker[open] form')
  }
  const picker = open()
  assert.equal(picker.elements.day.selectedOptions[0].textContent, 'Rozkwitanie (Mitterfrühl)')
  picker.querySelector('[data-cancel]').click()
  assert.equal(date.value, 'Po bitwie')
  assert.deepEqual(events, [])
  date.value = ''
  delete ctx.calendarDay
  const latest = open()
  assert.equal(latest.elements.day.value, '6')
  assert.equal(latest.elements.month.value, '8')
  latest.querySelector('[data-cancel]').click()
  date.value = '12 Nachgeheim 2519 KI'
  const choice = open()
  assert.equal(choice.elements.day.value, '12')
  choice.elements.day.value = 0
  choice.querySelector('[type=submit]').click()
  assert.equal(date.value, 'Dzień Tajemnicy 2519 KI')
  assert.deepEqual(events, ['input', 'change'])
  for (const original of ['ok. 3–5 Nachexen 2512 KI','Hexentag 2512 KI, 19:45','3 Nachexen 2512 KI 19:45']) {
    date.value = original
    open().querySelector('[type=submit]').click()
    assert.equal(date.value, original)
  }
  assert.deepEqual(events, ['input', 'change'])
  assert.ok(d.open)
  assert.equal(document.querySelector('.ki-picker[open]'), null)
})
