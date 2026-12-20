import test from 'node:test'
import assert from 'node:assert/strict'
import { screenWriter } from '../public/screen-save.js'

function setup(t, respond = ({rev}) => ({rev:rev + 1})) {
  t.mock.timers.enable({apis:['setTimeout']})
  const calls = [], statuses = []
  let report = ''
  const writer = screenWriter({
    initialRev: 3, delay: 500,
    read: () => ({report}),
    send: async payload => {
      calls.push(payload)
      return respond(payload, calls.length)
    },
    status: (name, err) => statuses.push([name, err])
  })
  t.after(() => writer.stop())
  const edit = text => { report = text; writer.changed() }
  return {writer, edit, calls, statuses, tick: ms => t.mock.timers.tick(ms)}
}

test('automatyczny zapis czeka na przerwę w pisaniu i wysyła ostatni tekst', async t => {
  const {writer, edit, calls, statuses, tick} = setup(t)
  edit('W')
  tick(450)
  edit('W drodze')
  tick(499)
  assert.equal(calls.length, 0)
  assert.equal(writer.dirty(), true)
  tick(1)
  assert.deepEqual(calls, [{rev:3, state:{report:'W drodze'}}])
  await writer.flush()
  assert.equal(writer.dirty(), false)
  assert.equal(writer.revision(), 4)
  assert.equal(statuses.at(-1)[0], 'saved')
})

test('wyjście wysyła zmiany od razu, równoległe próby czekają na ostatnią wersję', async t => {
  const first = Promise.withResolvers()
  const second = Promise.withResolvers()
  const sent = Promise.withResolvers()
  const {writer, edit, calls, tick} = setup(t, (_, n) => {
    if(n === 1) return first.promise
    sent.resolve()
    return second.promise
  })
  edit('Świt')
  const save = writer.flush()
  edit('Świt. Wóz')
  edit('Świt. Wóz rusza.')
  const leave = writer.flush()
  assert.equal(calls.length, 1)
  first.resolve({rev:12})
  await sent.promise
  assert.equal(writer.dirty(), true)
  assert.deepEqual(calls[1], {rev:12, state:{report:'Świt. Wóz rusza.'}})
  second.resolve({rev:13})
  await Promise.all([save, leave])
  tick(1000)
  assert.equal(writer.revision(), 13)
  assert.equal(writer.dirty(), false)
  assert.equal(calls.length, 2)
})

test('zmiana tuż po odpowiedzi serwera nie ginie przy drugim flush', async t => {
  const {writer, edit, calls} = setup(t)
  edit('A')
  const save = writer.flush()
  const leave = Promise.resolve().then(() => { edit('B'); return writer.flush() })
  await Promise.all([save, leave])
  assert.equal(writer.dirty(), false)
  assert.deepEqual(calls.map(x => [x.rev, x.state.report]), [[3,'A'], [4,'B']])
})

test('błąd połączenia zostawia szkic i wersję do ponowienia', async t => {
  const offline = Error('Połączenie przerwane')
  const {writer, edit, calls, statuses, tick} = setup(t, ({rev}, n) => {
    if(n === 1) throw offline
    return {rev:rev + 1}
  })
  edit('Bród')
  tick(500)
  await assert.rejects(writer.flush(), offline)
  assert.equal(writer.dirty(), true)
  assert.equal(writer.revision(), 3)
  assert.deepEqual(statuses.at(-1), ['failed', offline])
  await writer.flush()
  assert.deepEqual(calls[0], calls[1])
  assert.equal(writer.dirty(), false)
  assert.equal(writer.revision(), 4)
})

test('stop anuluje oczekujący zapis i wycisza późną odpowiedź serwera', async t => {
  const pending = Promise.withResolvers()
  const {writer, edit, calls, statuses, tick} = setup(t, () => pending.promise)
  edit('A')
  const save = writer.flush()
  edit('B')
  writer.stop()
  const count = statuses.length
  pending.resolve({rev:4})
  await save
  edit('C')
  tick(1000)
  assert.equal(statuses.length, count)
  assert.equal(calls.length, 1)
  assert.equal(writer.dirty(), true)
})
