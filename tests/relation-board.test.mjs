import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { JSDOM } from 'jsdom'
import { attachBoard } from '../public/board-attach.js'
import { WIDTH, HEIGHT } from '../public/board-geometry.js'
import { createBoards } from '../server/boards.mjs'
import { createStore } from '../server/store.mjs'

const card = (id, kind = 'bn') => ({ id, kind, title: id })
const edge = (kind, from, to) => ({ kind, from, to, note: 'Tajemnica MG' })

async function openDialog(t, entries, relations, initial) {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  window.HTMLDialogElement.prototype.close ??= function () { this.open = false }
  globalThis.window = window
  globalThis.document = window.document
  const db = new DatabaseSync(':memory:')
  t.after(() => {
    db.close()
    window.close()
    delete globalThis.window
    delete globalThis.document
  })
  const boards = createBoards(db, createStore(db)), scope = 'world'
  if (initial) boards.write(scope, { op: 'save', rev: 0, state: initial })
  const saves = []
  let opened
  await attachBoard({
    scope, title: 'Świat', active: () => true,
    go(view, id) { assert.equal(view, 'boards'); opened = id },
    async api(url, data) {
      if (data) {
        saves.push(data)
        return boards.write(data.scope, data)
      }
      const id = new URL(url, 'http://localhost').searchParams.get('id')
      return id ? boards.read(scope, id) : boards.list(scope)
    }
  }, entries, relations)
  const d = document.querySelector('dialog'), form = d.querySelector('form')
  assert.doesNotMatch(d.textContent, /wydarze|z osi|statusy/i)
  const error = form.querySelector('[role=alert]')
  async function submit() {
    form.requestSubmit()
    await t.waitFor(() => assert.ok(!d.open || error.textContent))
    if (opened) return boards.read(scope, opened).state
  }
  if (!initial) form.elements.title.value = 'Diagram'
  return { arrows: form.querySelector('[type=checkbox]'), error, saves, submit }
}

test('kopia drzewa zachowuje pokolenia, kierunek więzi i wyłącznie widoczne karty bez notatek', async t => {
  const entries = [card('Jan'), card('Ewa'), card('Adam')]
  const relations = [edge('parent', 'Adam', 'Jan'), edge('partner', 'Ewa', 'Adam'),
    edge('adopt', 'Ewa', 'Jan'), edge('parent', 'Jan', 'Poza diagramem')]
  const { arrows, saves, submit } = await openDialog(t, entries, relations)
  assert.ok(arrows.checked && !arrows.disabled)
  const { nodes, edges } = await submit()
  assert.doesNotMatch(JSON.stringify(saves), /Tajemnica MG|Poza diagramem/)
  const [child, a, b] = nodes
  assert.deepEqual(nodes.map(n => n.cardId), entries.map(e => e.id))
  assert.equal(a.y, b.y)
  assert.ok(Math.abs(a.x - b.x) > WIDTH && child.y - a.y > HEIGHT)
  assert.ok(Math.abs(child.x - (a.x + b.x) / 2) <= 1)
  assert.deepEqual(edges.map(e => [e.from, e.to, e.label]), [
    [b.id, child.id, 'Rodzic i dziecko'], [a.id, b.id, 'Partnerstwo'], [a.id, child.id, 'Adopcja']
  ])
})

test('kilka relacji frakcji w obu kierunkach dostaje jeden wspólny podpis', async t => {
  const factions = ['Port', 'Gildia', 'Zakon'].map(id => card(id, 'frakcja'))
  const { submit } = await openDialog(t, factions, [
    edge('ally', 'Port', 'Gildia'), edge('trade', 'Gildia', 'Port'), edge('enemy', 'Zakon', 'Port')
  ])
  const { nodes, edges } = await submit()
  assert.deepEqual(edges.map(e => e.label), ['Sojusz · Handel', 'Wrogość'])
  assert.ok(nodes.slice(1).every(n => n.y > nodes[0].y))
})

test('przeciwne kontakty mają na wspólnej linii kierunki względem strzałki tablicy', async t => {
  const entries = [card('Jan'), card('Ewa'), card('Cech', 'frakcja')]
  const { submit } = await openDialog(t, entries, [
    edge('debt', 'Jan', 'Ewa'), edge('mentor', 'Ewa', 'Jan'),
    edge('contact', 'Jan', 'Cech'), edge('debt', 'Cech', 'Jan'), edge('debt', 'Jan', 'Cech'),
    edge('contact', 'Ewa', 'Cech'), edge('work', 'Cech', 'Ewa')
  ])
  const { nodes: [jan, ewa, guild], edges } = await submit()
  assert.deepEqual(edges.map(e => [e.from, e.to, e.label]), [
    [jan.id, ewa.id, 'Dług → · Nauka ←'],
    [guild.id, jan.id, 'Kontakt · Dług → · Dług ←'],
    [guild.id, ewa.id, 'Kontakt · Zlecenie lub praca']
  ])
})

test('wyłączenie strzałek pozostawia układ hierarchii na nowej tablicy', async t => {
  const entries = [card('Jan'), card('Filia', 'frakcja'), card('Zakon', 'frakcja')]
  const { arrows, submit } = await openDialog(t, entries, [
    edge('leader', 'Filia', 'Jan'), edge('branch', 'Zakon', 'Filia')
  ])
  arrows.click()
  const { nodes, edges } = await submit()
  assert.deepEqual(edges, [])
  assert.ok(nodes[0].y > nodes[1].y && nodes[1].y > nodes[2].y)
})

test('na istniejącą tablicę trafiają tylko brakujące karty bez zmiany jej strzałek', async t => {
  const pinned = { id: 'a', kind: 'card', cardId: 'Jan', x: -40, y: 33, color: 'red' }
  const note = { id: 'b', kind: 'note', text: 'Trop', x: 500, y: 30, color: 'gold' }
  const initial = { title: 'Port', nodes: [pinned, note], edges: [{ id: 'c', from: 'a', to: 'b', label: 'ślad' }] }
  const { arrows, submit } = await openDialog(t, [card('Jan'), card('Ewa')], [edge('partner', 'Jan', 'Ewa')], initial)
  assert.ok(arrows.disabled && arrows.closest('label').hidden)
  const state = await submit()
  const added = state.nodes.at(-1)
  assert.equal(added.cardId, 'Ewa')
  assert.deepEqual(state, { ...initial, nodes: [pinned, note, added] })
})

for (const entries of [[card('Jan')], [card('Jan'), card('Ewa')]]) {
  test('bez relacji formularz pomija opcję strzałek · karty ' + entries.length, async t => {
    const { arrows, submit } = await openDialog(t, entries, [])
    assert.equal(arrows, null)
    const { nodes, edges } = await submit()
    assert.equal(nodes.length, entries.length)
    assert.deepEqual(edges, [])
  })
}

test('ponad 500 par pozwala wyłączyć strzałki bez zapisywania części diagramu', async t => {
  const entries = Array.from({ length: 33 }, (_, i) => card(String(i), 'frakcja'))
  const relations = entries.flatMap((a, i) => entries.slice(0, i).map(b => edge('trade', a.id, b.id)))
  const { arrows, error, saves, submit } = await openDialog(t, entries, relations)
  await submit()
  assert.match(error.textContent, /500/)
  assert.equal(saves.length, 0)
  arrows.click()
  const { nodes, edges } = await submit()
  assert.deepEqual(edges, [])
  assert.equal(nodes.length, entries.length)
  for (const [i, a] of nodes.entries()) {
    for (const b of nodes.slice(0, i)) {
      assert.ok(Math.abs(a.x - b.x) >= WIDTH || Math.abs(a.y - b.y) >= HEIGHT)
    }
  }
})
