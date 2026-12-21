import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarSession } from '../public/calendar-session.js'

const scope = 'Port & Góry'
const patrol = { id: 'a', title: 'Patrol', text: '', day: 402, repeat: 'once' }
const fair = { id: 'b', title: 'Jarmark', text: '', day: 410, repeat: 'yearly' }
const initial = { rev: 1, today: 400, reminders: [patrol, fair] }

async function setup(t) {
  let state = structuredClone(initial)
  const writes = [], updates = []
  const api = t.mock.fn(async (url, data) => {
    if (!data) {
      assert.equal(url, '/api/calendar?scope=' + encodeURIComponent(scope))
      return structuredClone(state)
    }
    assert.equal(url, '/api/calendar')
    assert.equal(data.scope, scope)
    const { scope: _, ...next } = structuredClone(data)
    writes.push(next)
    if (next.rev !== state.rev) throw Object.assign(Error('Konflikt wersji'), { status: 409 })
    state = { ...next, rev: state.rev + 1 }
    return structuredClone(state)
  })
  const ctx = { scope, api, active: () => true }
  const session = calendarSession(ctx, value => updates.push(value))
  const other = calendarSession(ctx, () => {})
  await Promise.all([session.check(), other.check()])
  return { session, other, api, writes, updates }
}

test('po 409 sesja łączy równoczesne zmiany różnych przypomnień', async t => {
  const { session, other, writes, updates } = await setup(t)
  const moved = { ...patrol, day: 403 }
  const renamed = { ...fair, title: 'Jarmark zimowy' }
  await Promise.all([other.reminder(patrol, moved), session.reminder(fair, renamed)])
  assert.deepEqual(writes, [
    { ...initial, reminders: [moved, fair] },
    { ...initial, reminders: [patrol, renamed] },
    { ...initial, rev: 2, reminders: [moved, renamed] }
  ])
  assert.deepEqual(updates.at(-1), { ...initial, rev: 3, reminders: [moved, renamed] })
})

test('konflikt bieżącej daty wyświetla nowszą wersję i nie ponawia zapisu', async t => {
  const { session, other, writes, updates } = await setup(t)
  await other.change('today', 400, 401)
  await assert.rejects(session.change('today', 400, 402), /innym urządzeniu/)
  assert.deepEqual(writes.map(row => row.rev), [1, 1])
  assert.deepEqual(updates.at(-1), { ...initial, rev: 2, today: 401 })
  assert.equal(session.busy(), false)
  await session.change('today', 401, 403)
  assert.deepEqual(writes.at(-1), { ...initial, rev: 2, today: 403 })
})

test('edycja nie przywraca przypomnienia usuniętego na drugim urządzeniu', async t => {
  const { session, other, writes, updates } = await setup(t)
  await other.reminder(patrol, null)
  await assert.rejects(session.reminder(patrol, { ...patrol, text: 'Port' }), /innym urządzeniu/)
  assert.equal(writes.length, 2)
  assert.deepEqual(updates.at(-1), { ...initial, rev: 2, reminders: [fair] })
})

test('spóźniony GET nie cofa zapisu ani wersji używanej do kolejnej zmiany', async t => {
  const { session, api, writes, updates } = await setup(t)
  const delayed = Promise.withResolvers()
  api.mock.mockImplementationOnce(() => delayed.promise)
  const reading = session.check()
  await session.change('today', 400, 401)
  delayed.resolve(structuredClone(initial))
  await reading
  assert.deepEqual(updates, [initial, { ...initial, rev: 2, today: 401 }])
  await session.change('shift', 0, 3)
  assert.deepEqual(writes.map(row => row.rev), [1, 2])
  assert.deepEqual(writes.at(-1), { ...initial, rev: 2, today: 401, shift: 3 })
})

test('niedostępny serwer nie zmienia widoku i pozwala ponowić zapis', async t => {
  const { session, api, updates } = await setup(t)
  const unavailable = Object.assign(Error('Serwer niedostępny'), { status: 503 })
  api.mock.mockImplementationOnce(async () => { throw unavailable })
  await assert.rejects(session.check(), unavailable)
  api.mock.mockImplementationOnce(async () => { throw unavailable })
  await assert.rejects(session.change('today', 400, 401), unavailable)
  assert.equal(session.busy(), false)
  assert.deepEqual(updates, [initial])
  await session.change('today', 400, 401)
  assert.deepEqual(updates.at(-1), { ...initial, rev: 2, today: 401 })
})

for (const saving of [false, true]) {
  test('stop ignoruje wynik trwającego ' + (saving ? 'zapisu' : 'odczytu') + ' i blokuje kolejne żądania', async t => {
    const { session, api, updates } = await setup(t)
    const delayed = Promise.withResolvers()
    api.mock.mockImplementationOnce(() => delayed.promise)
    const pending = saving ? session.change('today', 400, 401) : session.check()
    assert.equal(session.busy(), saving)
    session.stop()
    const calls = api.mock.callCount()
    delayed.resolve({ ...initial, rev: 2, today: 401 })
    await pending
    assert.equal(session.busy(), false)
    await session.check()
    await assert.rejects(session.change('today', 400, 402), /zamknięty/)
    assert.equal(api.mock.callCount(), calls)
    assert.deepEqual(updates, [initial])
  })
}
