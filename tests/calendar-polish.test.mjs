import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { dateKey, festivalIndex } from '../public/dates.js'
import { calendarDateLabel, formatDay, fromDay, parseDates, toDay, weekdayNames, weekdays } from '../public/calendar-ki.js'
import { bindDateFields, dateFields } from '../public/calendar-picker.js'

// Księga Zbawienia, s. 140–141. Nazwa oryginalna, nagłówek, forma w dacie i starsze zapisy.
const months = [
  ['Nachexen', 'Powiedźmie', 'Powiedźmia', 'Nachhexen', 'Po Wiedźmach', 'Po Czarach'],
  ['Jahrdrung', 'Zmiana Roku', 'Zmiany Roku', 'Przełomu Roku'],
  ['Pflugzeit', 'Czas Orki', 'Czasu Orki', 'Pfugzeit', 'Orki'],
  ['Sigmarzeit', 'Czas Sigmara', 'Czasu Sigmara', 'Sigmara'],
  ['Sommerzeit', 'Czas Lata', 'Czasu Lata', 'Lata'],
  ['Vorgeheim', 'Przed Tajemnicą', 'Przed Tajemnicą', 'Przed Tajemnicami'],
  ['Nachgeheim', 'Po Tajemnicy', 'Po Tajemnicy', 'Po Tajemnicach'],
  ['Erntezeit', 'Czas Zbiorów', 'Czasu Zbiorów', 'Erntzeit', 'Czasu Żniw', 'Zbiorów', 'Żniw'],
  ['Brauzeit', 'Czas Warzenia', 'Czasu Warzenia', 'Czasu Warzenia Piwa', 'Warzenia'],
  ['Kaldezeit', 'Czas Mrozów', 'Czasu Mrozów', 'Czasu Chłodu', 'Czasu Chłodów', 'Chłodów'],
  ['Ulriczeit', 'Czas Ulryka', 'Czasu Ulryka', 'Ulryka', 'Ulryka Wilka'],
  ['Vorhexen', 'Przedwiedźmie', 'Przedwiedźmia', 'Przed Wiedźmami', 'Przed Czarami']
]

const feasts = [
  [1, 'Hexentag', 'Dzień Wiedźm', 'Noc Wiedźm', 'Nowy Rok'],
  [3, 'Mitterfrühl', 'Rozkwitanie', 'Równonoc Wiosenna'],
  [6, 'Sonnstill', 'Dzień Słońca', 'Przesilenie Letnie'],
  [7, 'Geheimnistag', 'Dzień Tajemnicy', 'Dzień Tajemnic', 'Noc Tajemnicy'],
  [9, 'Mittherbst', 'Przekwitanie', 'Równonoc Jesienna'],
  [12, 'Mondstille', 'Uśpienie', 'Przesilenie Zimowe']
]

test('kalendarz tłumaczy daty z wcześniejszych kart i zachowuje zakres, czas oraz komentarze MG', () => {
  for(const [name,,dated] of months)
    assert.equal(calendarDateLabel(`ok. 3–4 ${name} 2523 KI, 19:45 (atak)`),`ok. 3–4 ${dated} 2523 KI, 19:45 (atak)`)
  for(const [,name,polish] of feasts)
    assert.equal(calendarDateLabel(`${name} 2512 KI`),`${polish} 2512 KI`)
  assert.equal(calendarDateLabel('11 Nachexen 2512, po przybyciu Nachexen'), '11 Powiedźmia 2512, po przybyciu Nachexen')
  assert.equal(calendarDateLabel('17 Czasu Zbiorów 2523 KI'), '17 Czasu Zbiorów 2523 KI')
  assert.equal(calendarDateLabel('17 Erntzeit 2523 KI'), '17 Czasu Zbiorów 2523 KI')
  assert.equal(calendarDateLabel(undefined), undefined)
})

test('data zawiera odmienioną nazwę miesiąca, a wszystkie warianty zachowują dzień i godzinę', () => {
  for (const [i, names] of months.entries()) {
    const n = toDay(2523, i + 1, 25)
    assert.equal(formatDay(n), `25 ${names[2]} 2523 KI`)
    for (const name of names) {
      const date = `25 ${name} 2523 KI, 19:45`
      assert.equal(dateKey({ date }), `02523-${String(i + 1).padStart(2, '0')}-25 19:45`, date)
      assert.deepEqual(parseDates({ date }), { start: n, end: n, estimated: false }, date)
    }
  }
})

test('polskie nazwy świąt oraz starsze zapisy wskazują ten sam dzień poza tygodniem', () => {
  for (const [i, [month, original, polish, ...aliases]] of feasts.entries()) {
    const n = toDay(2523, month, 0)
    assert.equal(formatDay(n), `${polish} 2523 KI`)
    assert.equal(fromDay(n).weekday, null)
    for (const name of [original, polish, ...aliases]) {
      const date = `${name} 2523 KI`
      assert.equal(festivalIndex(dateKey({ date })), i, date)
      assert.deepEqual(parseDates({ date }), { start: n, end: n, estimated: false }, date)
    }
  }
})

test('polskie daty zachowują kolejność wszystkich 400 dni między sąsiednimi latami', () => {
  const first = toDay(2523, 1, 0)
  let previous = dateKey({ date: '33 Vorhexen 2522 KI' })
  for (let n = first; n <= first + 400; n++) {
    const date = formatDay(n)
    const key = dateKey({ date })
    assert.ok(previous < key, date)
    previous = key
  }
})

test('lista miesięcy i świąt pokazuje polską nazwę przed oryginalną', t => {
  const initial = toDay(2523, 1, 0)
  const { window } = new JSDOM(`<form>${dateFields(initial)}</form>`)
  t.after(() => window.close())
  const form = window.document.querySelector('form')
  const { month, day } = form.elements
  const read = bindDateFields(form, initial)
  assert.deepEqual(Array.from(month.options, option => option.textContent),
    months.map(([original, polish]) => `${polish} (${original})`))
  for (const [before, original, polish] of feasts) {
    month.value = before
    month.dispatchEvent(new window.Event('change'))
    assert.equal(day.selectedOptions[0].textContent, `${polish} (${original})`)
    assert.equal(read(), toDay(2523, before, 0))
  }
})

test('polskie nazwy dni tygodnia odpowiadają oryginalnym w tej samej kolejności', () => {
  assert.deepEqual(weekdays.map((name, i) => [name, weekdayNames[i]]), [
    ['Wellentag', 'Dzień Pracy'], ['Aubentag', 'Dzień Poboru'],
    ['Marktag', 'Dzień Targowy'], ['Backertag', 'Dzień Wypieków'],
    ['Bezahltag', 'Dzień Podatków'], ['Königstag', 'Dzień Królewski'],
    ['Angestag', 'Początek Tygodnia'], ['Festag', 'Dzień Świąteczny']
  ])
})
