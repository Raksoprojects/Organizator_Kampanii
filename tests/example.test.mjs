import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleEntries } from '../scripts/example.mjs'
import { dateKey, isOpen, timelineGroup } from '../public/dates.js'
import { createIndex } from '../public/links.js'

test('Graufeld oddziela historię od propozycji i wiąże fakty z rozegranymi sesjami', () => {
  const entries = exampleEntries()
  const index = createIndex(entries)
  assert.equal(index.byId.size, entries.length)
  for (const e of entries) {
    assert.equal(index.resolve(e.title)?.id, e.id, e.title)
    assert.deepEqual([...index.missing.get(e.id)], [], e.title)
    for (const id of e.related) assert.ok(index.links.get(e.id).has(id), e.id + ' → ' + id)
  }

  function group(name) {
    const rows = entries.filter(e => timelineGroup(e) === name).sort((a, b) => a.order - b.order)
    assert.ok(rows.length, name)
    assert.equal(new Set(rows.map(e => e.order)).size, rows.length, name)
    for (const e of rows) assert.ok(Number.isInteger(e.order) && e.order > 0, e.id)
    return rows
  }
  const facts = group('historia')
  const proposals = group('wydarzenie')
  const sessions = group('sesja')
  assert.ok(proposals.every(e => isOpen(e) && e.status === 'planowane'))
  for (const rows of [facts, sessions]) {
    const dates = rows.map(dateKey)
    assert.ok(dates.every(Boolean))
    assert.deepEqual(dates, dates.toSorted())
  }
  assert.ok(dateKey(facts.at(-1)) <= dateKey(sessions.at(-1)))
  for (const session of sessions) {
    const linked = facts.filter(e => index.backlinks.get(session.id).has(e.id))
    assert.ok(linked.length, session.title)
    for (const fact of linked) assert.equal(dateKey(fact), dateKey(session), fact.title)
  }
})
