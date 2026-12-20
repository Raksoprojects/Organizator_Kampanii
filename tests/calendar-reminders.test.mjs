import test from 'node:test'
import assert from 'node:assert/strict'
import { nextOccurrence, occurrences, upcoming } from '../public/calendar-reminders.js'

function reminder(id, day, repeat = 'once', interval) {
  const item = { id, title: id, text: '', day, repeat }
  if (repeat === 'interval') item.interval = interval
  return Object.freeze(item)
}

test('Jednorazowe przypomnienie pozostaje aktywne do wyznaczonego dnia włącznie', () => {
  const item = reminder('Spotkanie', 801)
  assert.equal(nextOccurrence(item, 400), 801)
  assert.equal(nextOccurrence(item, 801), 801)
  assert.equal(nextOccurrence(item, 802), null)
  assert.deepEqual(occurrences([item], 801, 801), [{ reminder: item, day: 801 }])
})

test('Rocznica powraca w tym samym dniu roku, począwszy od pierwszego terminu', () => {
  const item = reminder('Rocznica', 1199, 'yearly')
  assert.equal(nextOccurrence(item, 799), 1199)
  assert.equal(nextOccurrence(item, 1200), 1599)
  assert.equal(nextOccurrence(item, 1599), 1599)
  assert.equal(nextOccurrence(item, 3999600), 3999999)
  assert.equal(nextOccurrence(item, 4000000), null)
})

test('Widok obejmuje obie granice i zachowuje kolejność wpisów tego samego dnia', () => {
  const annual = reminder('Święto', 400, 'yearly')
  const patrol = reminder('Warta', 401, 'interval', 3)
  const visit = reminder('Gość', 799)
  const items = Object.freeze([annual, patrol, visit])
  assert.deepEqual(occurrences(items, 797, 803), [
    { reminder: patrol, day: 797 },
    { reminder: visit, day: 799 },
    { reminder: annual, day: 800 },
    { reminder: patrol, day: 800 },
    { reminder: patrol, day: 803 }
  ])
  assert.deepEqual(occurrences(items, 803, 797), [])
})

test('Cykle dzienne i dziesięcioletnie kończą się na granicy kalendarza', () => {
  const daily = reminder('Warta', 400, 'interval', 1)
  const decade = reminder('Jubileusz', 400, 'interval', 4000)
  assert.equal(nextOccurrence(decade, 401), 4400)
  assert.equal(nextOccurrence(decade, 3999999), null)
  assert.deepEqual(occurrences([daily], 3999998, 4000100), [
    { reminder: daily, day: 3999998 }, { reminder: daily, day: 3999999 }
  ])
})

test('Najbliższe terminy pomijają przeszłe wpisy i pokazują każdy cykl raz', () => {
  const daily = reminder('Warta', 401, 'interval', 1)
  const once = Array.from({ length: 7 }, (_, i) => reminder(String(i), 807 - i))
  const items = [...once, reminder('Dawne', 799), daily]
  assert.deepEqual(upcoming(items, 800).map(row => row.day), [800, 801, 802, 803, 804, 805])
  assert.deepEqual(upcoming(items, 800, 2), [
    { reminder: daily, day: 800 }, { reminder: once[6], day: 801 }
  ])
  assert.deepEqual(upcoming(items, 800, 0), [])
})

test('Błędne terminy i odstępy nie tworzą wystąpień', () => {
  const invalid = [
    reminder('Za wcześnie', 399), reminder('Za późno', 4000000), reminder('Ułamek', 400.5),
    reminder('Nieznany cykl', 400, 'other'),
    ...[undefined, 0, -1, 0.5, '2', 4001].map(n => reminder(String(n), 400, 'interval', n))
  ]
  assert.deepEqual(occurrences(invalid, 400, 800), [])
  assert.deepEqual(upcoming(invalid, 400), [])
})
