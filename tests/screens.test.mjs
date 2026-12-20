import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createStore } from '../server/store.mjs'
import { createScreens, screenData } from '../server/screens.mjs'
import { seenSection } from '../public/evidence.js'

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const store = createStore(db)
  const screens = createScreens(db, store)
  const { id: scope } = store.changeCampaign({ name: 'Most' })
  const add = (title, fields = {}) => store.save(scope, { title, kind: 'wydarzenie', ...fields }).id
  const get = id => store.entry(scope, id)
  const read = (key = 'next') => screens.read(scope, key)
  const write = (state, options = {}) => screens.write(scope, {
    key: 'next', rev: 0, base: store.version(), state, ...options
  })
  return { db, store, screens, scope, add, get, read, write }
}

const actor = { id: 'a', name: 'Strażnik', initiative: 40, hp: 5, maxHp: 10, cardId: '' }
const combat = { round: 2, current: actor.id, actors: [actor] }

test('autosave ekranu MG ma własną wersję, odrębną dla każdej kampanii', t => {
  const { db, store, screens, scope, read, write } = setup(t)
  const { id: second } = store.changeCampaign({ name: 'Las' })
  const version = store.version()
  const phone = createScreens(db, store)
  const initial = phone.read(scope, 'next')
  assert.deepEqual(initial, { rev: 0, state: null })
  const state = { gm: 'Zamknięte przejście', initiative: combat }
  assert.deepEqual(write(state), { key: 'next', rev: 1 })
  assert.deepEqual(phone.read(scope, 'next').state.initiative, combat)
  assert.throws(() => phone.write(scope, { key: 'next', rev: initial.rev, state: {} }), { status: 409 })
  assert.deepEqual(read(), { rev: 1, state: screenData(state) })
  assert.deepEqual(screens.read(second, 'next'), initial)
  screens.write(second, { key: 'next', rev: 0, state: { gm: 'Polana' } })
  assert.equal(read().state.gm, state.gm)
  assert.equal(screens.read(second, 'next').state.gm, 'Polana')
  assert.equal(store.version(), version)
  assert.deepEqual(store.read(scope), [])
  assert.deepEqual(store.read('world'), [])
})

test('niepoprawna kolejka lub lista zadań nie nadpisuje działającego ekranu', t => {
  const { read, write } = setup(t)
  write({ initiative: combat })
  const before = read()
  for (const bad of [
    { current: 'brak' }, { round: 0 }, { actors: [actor, actor] },
    { actors: [{ ...actor, name: '  ' }] }, { actors: [{ ...actor, name: { trim: 'x' } }] }, { actors: [{ ...actor, hp: 11 }] },
    { actors: [{ ...actor, hp: -1 }] }, { actors: [{ ...actor, initiative: 12.5 }] }
  ]) {
    assert.throws(() => write({ initiative: { ...combat, ...bad } }, { rev: before.rev }), { status: 400 })
  }
  for (const bad of [{ items: ['a', 'a'] }, { items: ['a'], done: ['b'] }, { done: ['a', 'a'] }]) {
    assert.throws(() => write(bad, { rev: before.rev }), { status: 400 })
  }
  assert.deepEqual(read(), before)
})

test('zapis planu przenosi szkic na klucz sesji i zamyka stare formularze', t => {
  const { store, scope, add, get, read, write } = setup(t)
  add('Prolog', { kind: 'sesja', order: 4, status: 'rozegrana' })
  const open = add('Droga do lasu', { status: 'planowane', next: 'Przejście przez most' })
  const fact = add('Powódź', { status: 'potwierdzone', date: '2450 KI' })
  const clue = add('Stara mapa', { kind: 'przedmiot' })
  const secret = add('Dług', { kind: 'wątek', next: 'Tajny dłużnik', meta: { tylko_mg: true } })
  const hidden = add('Tożsamość wroga', { kind: 'sekret' })
  const surprise = add('Tajny rytuał', { status: 'planowane', meta: { tylko_mg: true } })
  const state = { goal: 'Znajdź bród', items: [open, fact, clue, secret, hidden, surprise], done: [open],
    date: '2500 KI', report: 'Znaleziono tratwę', gm: 'Pościg za drużyną', initiative: combat }
  const { rev } = write(state)
  const plan = write(state, { rev, op: 'plan' })
  assert.deepEqual(read(), { rev: rev + 1, state: null })
  assert.deepEqual(read(plan.key), { rev: plan.rev, state: screenData({ ...state, dateOrigin: state.date }) })
  assert.throws(() => write(state, { rev, op: 'plan' }), { status: 409 })
  assert.throws(() => write(state, { ...plan, op: 'plan' }), { status: 400 })
  const session = get(plan.key)
  assert.equal(session.title, 'Sesja 5')
  assert.equal(session.order, 5)
  assert.equal(session.status, 'planowana')
  assert.equal(session.date, state.date)
  assert.deepEqual(session.related, state.items)
  assert.match(session.body, /Znajdź bród/)
  assert.match(session.body, /Tło wydarzeń[\s\S]*Powódź[\s\S]*Plan scen[\s\S]*Droga do lasu/)
  assert.doesNotMatch(session.body, /Dług|Tożsamość wroga|Tajny rytuał|Tajny dłużnik|Pościg za drużyną|Znaleziono tratwę|Strażnik/)
  assert.equal(get(open).status, 'planowane')
  assert.equal(store.read(scope).filter(e => e.kind === 'sesja').length, 2)
})

test('podsumowanie oddziela wiedzę MG, zadania i wyraźnie zatwierdzone zdarzenia', t => {
  const { add, get, read, write } = setup(t)
  const old = add('Ulewa', { status: 'potwierdzone', order: 1, date: '2400 KI' })
  const a = add('Grobla', { status: 'propozycja', date: 'jutro', order: 3, known: 'Widziano dym' })
  const b = add('Cmentarz', { status: 'planowane', order: 4 })
  const c = add('Wieża', { status: 'planowane', order: 5 })
  const plan = write({ items: [a, b, c, old], title: 'Przeprawa' }, { op: 'plan' })
  const original = get(plan.key).body
  const state = { items: [a, b, c, old], done: [b], date: '2500 KI', report: 'Zajęto [[Wieża|wieżę]].',
    gm: 'Straż wycofała się w góry', initiative: combat }
  const saved = write(state, { ...plan, op: 'finish', date: '2501 KI', events: [c, a] })
  const session = get(plan.key)
  assert.equal(saved.key, plan.key)
  assert.equal(saved.rev, plan.rev + 1)
  assert.equal(session.status, 'rozegrana')
  assert.equal(session.date, '2500 KI')
  assert.ok(session.body.startsWith(original.split('## Na sesji')[0]))
  assert.equal(seenSection(session.body).trim(), state.report)
  assert.equal(session.gm, state.gm)
  assert.doesNotMatch(session.body, /Straż wycofała się|Strażnik/)
  assert.equal(get(a).known, 'Widziano dym')
  assert.equal(get(a).date, '2501 KI')
  assert.equal(get(a).planOrigin.date, 'jutro')
  assert.deepEqual(get(a).related, [session.id])
  assert.deepEqual([old, a, c].map(id => get(id).order), [1, 2, 3])
  assert.deepEqual([a, b, c].map(id => get(id).status), ['potwierdzone', 'planowane', 'potwierdzone'])
  assert.deepEqual(read(saved.key).state.initiative, combat)
  assert.throws(() => write(state, { ...saved, op: 'finish' }), { status: 409 })
  assert.throws(() => write(state, saved), { status: 409 })
})

test('istniejąca sesja zachowuje późniejsze poprawki MG, stare podsumowanie jest odrzucane', t => {
  const { scope, store, add, get, write } = setup(t)
  const old = add('Trakt', { kind: 'lokacja' })
  const scene = add('Powrót', { status: 'planowane' })
  const key = add('Wędrówka', { kind: 'sesja', order: 3, related: [old], status: 'planowana',
    body: 'Poprzedni plan', gm: 'Dawny sekret', meta: { status: 'planowana', data_swiata: '', tylko_mg: true } })
  const base = store.version()
  const state = { report: 'Rozmowa', gm: 'Nowy sekret', items: [scene], date: '2500 KI' }
  const saved = write(state, { key })
  store.save(scope, { id: key, version: get(key).version, body: 'Poprawiony plan', title: 'Wędrówka do lasu' })
  assert.throws(() => write(state, { ...saved, op: 'finish', base }), { status: 409 })
  assert.equal(get(key).status, 'planowana')
  write(state, { ...saved, op: 'finish' })
  const session = get(key)
  assert.equal(session.title, 'Wędrówka do lasu')
  assert.equal(session.order, 3)
  assert.match(session.body, /^Poprawiony plan/)
  assert.equal(session.gm, 'Dawny sekret\n\nNowy sekret')
  assert.deepEqual(session.meta, { status: 'rozegrana', data_swiata: '2500 KI', tylko_mg: true })
  assert.deepEqual(session.related, [old, scene])
  assert.equal(get(scene).status, 'planowane')
})

test('nowsza data na karcie sesji wymaga sprawdzenia starszego szkicu', t => {
  const { store, scope, get, write, read } = setup(t)
  const saved = write({ date: '2501 KI', report: 'Zapis' }, { op: 'plan' })
  const { key } = saved
  const { state } = read(key)
  store.save(scope, { id: key, version: get(key).version, date: '2502 KI' })
  assert.throws(() => write(state, { ...saved, op: 'finish' }), { status: 409 })
  assert.equal(get(key).date, '2502 KI')
  assert.equal(get(key).status, 'planowana')
  write({ ...state, dateOrigin: '2502 KI', date: '2503 KI' }, { ...saved, op: 'finish' })
  assert.equal(get(key).date, '2503 KI')
})

test('brak relacji, niedostępne karty lub zdarzenia spoza planu zatrzymują podsumowanie', t => {
  const { scope, store, add, read, write } = setup(t)
  const discarded = add('Odłożone', { status: 'odrzucona' })
  const rejected = add('Odłożone wydarzenie', { status: 'odrzucone' })
  const closed = add('Fakt', { status: 'potwierdzone' })
  const outside = add('Inna scena', { status: 'propozycja' })
  const actor = add('Sternik', { kind: 'bn' })
  const state = { items: [discarded, rejected, closed, actor], report: 'Zapis' }
  const before = store.read(scope)
  const fail = (patch, events, status) => assert.throws(
    () => write({ ...state, ...patch }, { op: 'finish', events }), { status })
  fail({ report: '  ' }, [], 400)
  fail({ items: ['brak'] }, [], 409)
  for (const id of [discarded, rejected, closed, outside, actor]) fail({}, [id], 400)
  assert.throws(() => read(actor), { status: 404 })
  assert.deepEqual(read(), { rev: 0, state: null })
  assert.deepEqual(store.read(scope), before)
})

test('błąd po przeniesieniu wydarzeń wycofuje całą sesję, oś i zmianę wersji', t => {
  const { db, store, scope, add, write, read, get } = setup(t)
  const scene = add('Warta', { status: 'planowane' })
  const state = { items: [scene], report: 'Ominięto strażników' }
  const saved = write(state)
  const before = { rows: store.read(scope), version: store.version(), screen: read() }
  // Symuluj błąd ostatniego zapisu już po zwolnieniu SAVEPOINT przenosin.
  db.exec("CREATE TRIGGER przerwij BEFORE INSERT ON screens WHEN NEW.key <> 'next' BEGIN SELECT RAISE(ABORT, 'przerwij'); END")
  const finish = () => write(state, { ...saved, op: 'finish', events: [scene] })
  assert.throws(finish, /przerwij/)
  assert.deepEqual({ rows: store.read(scope), version: store.version(), screen: read() }, before)
  db.exec('DROP TRIGGER przerwij')
  const result = finish()
  assert.equal(get(result.key).status, 'rozegrana')
  assert.equal(get(scene).status, 'potwierdzone')
})
