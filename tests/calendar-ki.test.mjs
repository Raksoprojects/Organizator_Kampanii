import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MIN_DAY, MAX_DAY, toDay, fromDay, formatDay, parseDates, moon, weekdays, weekdayNames
} from '../public/calendar-ki.js'
import { calendarIndex } from '../public/calendar-model.js'

test('każdy z 400 dni roku ma własną datę KI, również w latach 1 i 9999', () => {
  const feasts = new Map([
    [1, 'Dzień Wiedźm'], [67, 'Rozkwitanie'], [167, 'Dzień Słońca'],
    [201, 'Dzień Tajemnicy'], [267, 'Przekwitanie'], [367, 'Uśpienie']
  ])
  for (const year of [1, 2512, 9999]) {
    const counts = Array(12).fill(0)
    for (let ordinal = 1; ordinal <= 400; ordinal++) {
      const n = year * 400 + ordinal - 1
      const { year: y, month, day, ordinal: position, weekday } = fromDay(n)
      const date = formatDay(n)
      assert.equal(y, year, date)
      assert.equal(position, ordinal, date)
      assert.equal(toDay(year, month, day), n, date)
      assert.deepEqual(parseDates({ date }), { start: n, end: n, estimated: false }, date)
      if (feasts.has(ordinal)) {
        assert.equal(date, feasts.get(ordinal) + ' ' + year + ' KI')
        assert.equal(day, 0, date)
        assert.equal(weekday, null, date)
      } else {
        counts[month - 1]++
        assert.equal(day, counts[month - 1], date)
      }
    }
    assert.deepEqual(counts, [32, 33, 33, 33, 33, 33, 32, 33, 33, 33, 33, 33])
  }
})

test('granice kalendarza i długości miesięcy wykluczają nieistniejące dni', () => {
  assert.equal(MIN_DAY, 400)
  assert.equal(MAX_DAY, 3_999_999)
  assert.equal(formatDay(MIN_DAY), 'Dzień Wiedźm 1 KI')
  assert.equal(formatDay(MAX_DAY), '33 Przedwiedźmia 9999 KI')
  for (const n of [MIN_DAY - 1, MAX_DAY + 1, 400.5, '400']) {
    assert.equal(fromDay(n), null)
    assert.equal(formatDay(n), '')
  }
  for (const parts of [[0, 1, 1], [10000, 1, 0], [1, 0, 1], [1, 13, 1],
    [1, 2, 0], [1, 1, 33], [1, 7, 33], [1, 12, 34], [1, 1, 1.5]])
    assert.equal(toDay(...parts), null, parts.join('/'))
})

test('święta nie przesuwają tygodnia, a korekta Dnia Podatków zachowuje datę', () => {
  const { start } = parseDates({ date: '17 Czasu Zbiorów 2523 KI' })
  assert.equal(weekdays[fromDay(start).weekday], 'Backertag')
  assert.equal(weekdayNames[fromDay(start).weekday], 'Dzień Wypieków')
  assert.equal(weekdays[fromDay(start, 1).weekday], 'Bezahltag')
  assert.equal(weekdayNames[fromDay(start, 1).weekday], 'Dzień Podatków')
  const first = toDay(2512, 1, 1)
  assert.equal(weekdays[fromDay(first).weekday], 'Wellentag')
  assert.equal(weekdays[fromDay(first - 2).weekday], 'Festag')
  let ordinary = 0
  for (let n = first; n <= first + 400; n++) {
    const date = fromDay(n)
    assert.equal(date.weekday, date.day ? ordinary % 8 : null, formatDay(n))
    assert.deepEqual(fromDay(n, 7), { ...date, weekday: date.day ? (ordinary + 7) % 8 : null })
    if (date.day) ordinary++
  }
  assert.equal(fromDay(first + 400).weekday, 2)
})

test('cykl księżyca trwa 25 dni, a podwójna pełnia wypada dwa razy w roku', () => {
  const first = toDay(2512, 1, 0)
  const doubles = []
  for (let i = 0; i < 400; i++) {
    const n = first + i
    const { cycle, phase, full, double, label } = moon(n)
    assert.equal(cycle, i % 25)
    assert.equal(full, i % 25 === 0)
    assert.equal(label, moon(n + 25).label)
    assert.equal(phase, moon(n + 25).phase)
    if (double) doubles.push(formatDay(n))
  }
  assert.equal(moon(first).label, 'Pełnia')
  assert.equal(moon(first + 12).label, 'Nów')
  assert.deepEqual(doubles, ['Dzień Wiedźm 2512 KI', 'Dzień Tajemnicy 2512 KI'])
})

test('zakres obejmuje oba końce i wszystkie dni pomiędzy nimi', () => {
  const start = toDay(2512, 8, 31)
  const end = toDay(2512, 8, 33)
  for (const date of ['31–33 Erntezeit 2512 KI', '31 - 33. Czasu Zbiorów 2512', '31—33 Erntzeit 2512 IK'])
    assert.deepEqual(parseDates({ date }), { start, end, estimated: false }, date)
  const entry = { kind: 'wydarzenie', status: 'potwierdzone', date: 'ok. 31–33 Erntezeit 2512 KI' }
  assert.deepEqual(parseDates(entry), { start, end, estimated: true })
  const { days, initial } = calendarIndex([entry])
  assert.deepEqual([...days.keys()], [start, start + 1, end])
  for (const rows of days.values()) assert.equal(rows[0].entry, entry)
  assert.equal(initial, toDay(2512, 1, 1))
})

test('liczby w komentarzu MG nie tworzą ani nie zmieniają zakresu dat', () => {
  const start = toDay(2512, 1, 3)
  for (const [date, last] of [
    ['3 Nachexen 2512 KI, 3–5 godzin po zmroku', 3],
    ['3–4 noclegi, 3–5 Nachexen 2512 KI', 5],
    ['Wieczorem,3–5 Nachexen 2512 KI', 5]
  ]) {
    assert.deepEqual(parseDates({ date }), { start, end: toDay(2512, 1, last), estimated: false }, date)
  }
})

test('przybliżony zakres sesji zachowuje oba końce i nie ustawia daty kampanii', () => {
  const start = toDay(2514, 1, 3)
  const end = toDay(2514, 1, 5)
  for (const prefix of ['około ', 'okolo ', 'ok. ', 'ok.', '~ ', '~', 'circa ']) {
    const date = prefix + '3–5 Nachexen 2514 KI'
    const entry = { kind: 'sesja', status: 'rozegrana', date }
    assert.deepEqual(parseDates(entry), { start, end, estimated: true }, date)
    assert.equal(calendarIndex([entry]).initial, toDay(2512, 1, 1), date)
  }
})

test('rok porządkowy, opis i błędne zakresy nie wyznaczają dnia', () => {
  const entries = [
    '', '2512 KI', '2512–2513 KI', '5 przed KI', 'Nachexen 2512 KI', 'Po uczcie',
    'przed 5 Nachexen 2512 KI', 'po 5 Nachexen 2512 KI', 'najpóźniej 5 Nachexen 2512 KI',
    '33 Nachgeheim 2512 KI', '31–33 Nachexen 2512 KI', '6–2 Erntezeit 2512 KI'
  ].map(date => ({ kind: 'wydarzenie', status: 'rozegrane', date, sortYear: 2512 }))
  for (const entry of entries) assert.equal(parseDates(entry), null, entry.date)
  const { days, unplaced, initial } = calendarIndex(entries)
  assert.equal(days.size, 0)
  assert.deepEqual(unplaced.map(item => item.entry), entries)
  assert.equal(initial, toDay(2512, 1, 1))
})

test('ostatnia rozegrana sesja według kolejności ustawia koniec swojego zakresu', () => {
  const session = { kind: 'sesja', status: 'rozegrana' }
  const latest = { ...session, order: 2, date: '3–5 Sigmarzeit 2514 KI' }
  const { anchor, initial } = calendarIndex([
    latest,
    { ...session, order: 1, date: 'Hexentag 2515 KI' },
    { ...session, order: 3, date: '6 Sigmarzeit 2514 KI', estimated: true },
    { ...session, order: 4, date: '2516 KI' },
    { ...session, order: 5, date: '7 Sigmarzeit 2514 KI', status: 'planowana' },
    { kind: 'wydarzenie', status: 'potwierdzone', date: 'Mondstille 2516 KI' }
  ])
  assert.equal(anchor.entry, latest)
  assert.equal(initial, toDay(2514, 4, 5))
})

test('propozycje są oddzielone od faktów i nie przesuwają daty kampanii', () => {
  const plan = { kind: 'wydarzenie', status: 'planowane', date: 'Hexentag 2514 KI', order: 1 }
  const fact = { ...plan, status: 'rozegrane', order: 2 }
  const { days, anchor, initial } = calendarIndex([
    plan, fact,
    { ...plan, date: '1 Nachexen 2514 KI' },
    { ...fact, date: 'Mondstille 2513 KI', order: 3 },
    { ...fact, date: 'Mondstille 2515 KI', deleted: true },
    { ...plan, status: 'odrzucone' },
    { ...plan, status: 'do weryfikacji' }
  ])
  assert.equal(anchor.entry, fact)
  assert.equal(initial, toDay(2514, 1, 0))
  assert.equal(days.size, 3)
  assert.deepEqual(days.get(initial).map(({ entry, group, happened }) => [entry, group, happened]),
    [[fact, 'fact', true], [plan, 'plan', false]])
  assert.equal(calendarIndex([plan]).initial, toDay(2512, 1, 1))
})
