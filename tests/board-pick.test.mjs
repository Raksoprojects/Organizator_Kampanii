import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { pickBoardCards } from '../public/board-pick.js'
import { attachBoard } from '../public/board-attach.js'
import { WIDTH, HEIGHT } from '../public/board-geometry.js'

function setup(t) {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  window.HTMLDialogElement.prototype.close ??= function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  for (const key of ['window', 'document']) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value: window[key] })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.after(() => window.close())
}

function change(field, value) {
  field.value = value
  field.dispatchEvent(new window.Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}

const card = { id: 'list', kind: 'przedmiot', title: 'Żółty list', aliases: ['Ślad gońca'], tags: ['pieczęć'], pinned: true }

test('grupy i wyszukiwanie łączą słowa z różnych pól, pomijają kosz i zachowują zaznaczenie', t => {
  setup(t)
  const entries = [
    card,
    { id: 'a', title: 'Pożar', kind: 'wydarzenie', status: 'rozegrane', date: '23 Żniw 2520', chapter: 4 },
    { id: 'b', title: 'Pożar', kind: 'wydarzenie', status: 'planowane', meta: { tylko_mg: true } },
    { id: 'c', title: 'Sprawca', kind: 'sekret' },
    { ...card, id: 'd', deleted: true }
  ]
  const added = []
  const d = pickBoardCards({ entries }, new Set(['c', 'brak']), 2, ids => added.push(ids))
  const select = d.querySelector('select'), search = d.querySelector('input[type=search]')
  const group = name => change(select, [...select.options].find(o => o.textContent.startsWith(name)).value)
  const ids = () => [...d.querySelectorAll('[data-pick-card]')].map(b => b.dataset.pickCard)
  const row = id => d.querySelector(`[data-pick-card="${id}"]`)
  const confirm = d.querySelector('[data-confirm-pick]')
  assert.deepEqual(ids(), ['list', 'a', 'b', 'c'])
  assert.ok(confirm.disabled)
  group('Tylko MG')
  assert.deepEqual(ids(), ['b', 'c'])
  assert.ok(row('c').disabled)
  assert.match(row('c').textContent, /Na tablicy/)
  group('Przypięte')
  change(search, '  ZOLTY   gonca #pieczec ')
  assert.deepEqual(ids(), ['list'])
  row('list').click()
  group('Wydarzenia')
  assert.deepEqual(ids(), [])
  assert.match(d.textContent, /Brak kart/)
  change(search, 'zniw 2520 rozdzial 4')
  assert.deepEqual(ids(), ['a'])
  change(search, '')
  group('Sugerowany przebieg')
  assert.deepEqual(ids(), ['b'])
  group('Historia świata')
  assert.deepEqual(ids(), ['a'])
  row('a').click()
  group('Wszystkie')
  assert.equal(row('list').getAttribute('aria-pressed'), 'true')
  assert.ok(row('b').disabled)
  change(search, 'pozar')
  group('Zaznaczone')
  assert.equal(search.value, '')
  assert.deepEqual(ids(), ['list', 'a'])
  row('list').click()
  assert.deepEqual(ids(), ['a'])
  group('Wszystkie')
  assert.ok(!row('b').disabled)
  row('b').click()
  confirm.click()
  assert.deepEqual(added, [['a', 'b']])
  assert.ok(!d.open)
})

test('kolejna strona przenosi fokus, a błąd dodania nie usuwa wyboru', t => {
  setup(t)
  const entries = Array.from({ length: 41 }, (_, i) => ({ ...card, id: String(i), title: 'List ' + i }))
  const calls = []
  const d = pickBoardCards({ entries }, new Set(), 2, ids => {
    calls.push(ids)
    if (calls.length === 1) throw Error('Brak miejsca')
  })
  const first = d.querySelector('[data-pick-card]')
  first.click()
  assert.match(d.querySelector('[data-results]').textContent, /41/)
  d.querySelector('[data-more]').click()
  const last = d.querySelector('[data-pick-card="40"]')
  assert.equal(document.activeElement, last)
  assert.equal(d.querySelector('[data-more]'), null)
  last.click()
  const confirm = d.querySelector('[data-confirm-pick]')
  confirm.click()
  assert.equal(d.querySelector('[role=alert]').textContent, 'Brak miejsca')
  assert.ok(d.open && !confirm.disabled)
  first.click()
  assert.equal(d.querySelector('[role=alert]').textContent, '')
  confirm.click()
  assert.deepEqual(calls, [['0', '40'], ['40']])
})

test('na pełnej tablicy nie da się zaznaczyć ani dodać karty', t => {
  setup(t)
  const d = pickBoardCards({ entries: [card] }, new Set(), 0, assert.fail)
  assert.ok(d.querySelector('[data-pick-card]').disabled)
  assert.ok(d.querySelector('[data-confirm-pick]').disabled)
  assert.match(d.querySelector('[role=status]').textContent, /pełna/)
})

const board = { id: 'port', title: 'Port' }
const empty = { title: board.title, nodes: [], edges: [] }
const pinned = { id: 'n', kind: 'card', cardId: card.id, x: 0, y: 0, color: 'gold' }

// Każdy odczyt zwraca kolejną wersję tablicy po edycji na drugim urządzeniu.
async function attach(t, versions = [], conflicts = 0, selection = card) {
  setup(t)
  const saves = [], visits = [], messages = []
  let reads = 0
  await attachBoard({
    scope: 'świat', title: 'Kampania', active: () => true,
    go: (...args) => visits.push(args), toast: text => messages.push(text),
    async api(url, data) {
      const list = '/api/boards?scope=' + encodeURIComponent('świat')
      if (url === list) return [{ id: 'old', title: 'Dawna', archived: true }, board]
      if (url === list + '&id=port') return structuredClone(versions[reads++])
      assert.equal(url, '/api/boards')
      saves.push(data)
      if (saves.length <= conflicts) throw Object.assign(Error('Konflikt'), { status: 409 })
      return { id: data.id ?? 'new', rev: data.rev + 1 }
    }
  }, selection)
  const d = document.querySelector('dialog'), form = d.querySelector('form')
  const error = d.querySelector('[role=alert]')
  async function submit() {
    form.requestSubmit()
    await t.waitFor(() => assert.ok(!d.open || error.textContent))
  }
  return { d, form, error, submit, saves, visits, messages }
}

test('nowa tablica wymaga nazwy i zapisuje jeden odnośnik do karty', async t => {
  const { form, error, submit, saves, visits } = await attach(t)
  const { board, title } = form.elements
  assert.deepEqual([...board.options].map(o => o.value), ['port', ''])
  assert.ok(title.disabled)
  change(board, '')
  assert.equal(document.activeElement, title)
  change(title, '  ')
  await submit()
  assert.match(error.textContent, /nazwę/)
  assert.equal(saves.length, 0)
  change(title, '  Trop  ')
  await submit()
  assert.deepEqual(visits, [['boards', 'new']])
  assert.equal(saves.length, 1)
  const [node] = saves[0].state.nodes
  assert.ok(node.id && node.kind === 'card' && node.cardId === card.id)
  assert.deepEqual(saves[0], { op: 'save', scope: 'świat', rev: 0, state: { title: 'Trop', nodes: [node], edges: [] } })
})

test('tablica z osi zachowuje kolejność i rozróżnia fakty i propozycje', async t => {
  const entries = Array.from({length:7},(_,i)=>Object.freeze({
    id:String(7-i), kind:'wydarzenie', status:i?'planowane':'potwierdzone'
  }))
  const {form,submit,saves} = await attach(t,[],0,entries)
  change(form.elements.board,'')
  change(form.elements.title,'Przeprawa')
  form.elements.chain.click()
  await submit()
  assert.equal(saves.length,1)
  const {nodes,edges}=saves[0].state
  assert.deepEqual(nodes.map(n=>n.cardId),entries.map(e=>e.id))
  assert.deepEqual(nodes.map(n=>n.color),['blue',...Array(6).fill('gold')])
  assert.equal(edges.length,6)
  for (const [i,edge] of edges.entries()){
    assert.equal(edge.from,nodes[i].id)
    assert.equal(edge.to,nodes[i+1].id)
    assert.ok(nodes[i].x===nodes[i+1].x||nodes[i].y===nodes[i+1].y)
  }
})

test('grupa dopina tylko brakujące wydarzenia i zachowuje układ istniejącej tablicy',async t=>{
  const state={...empty,nodes:[pinned]}
  const {form,submit,saves}=await attach(t,[{rev:2,state}],0,[card,{...card,id:'kolejny'}])
  assert.ok(form.elements.chain.disabled)
  await submit()
  assert.equal(saves.length,1)
  assert.deepEqual(saves[0].state.nodes.map(n=>n.cardId),[card.id,'kolejny'])
  assert.deepEqual(saves[0].state.nodes[0],pinned)
  assert.deepEqual(saves[0].state.edges,[])
})

test('po konflikcie dopina kartę do nowego układu, zachowując niedostępną kartę i jej połączenie', async t => {
  const missing = { ...pinned, cardId: 'w-koszu', text: 'Ważny trop' }
  const note = { id: 'b', kind: 'note', color: 'red', text: 'Nowa notatka', x: 300, y: 0 }
  const state = { title: 'Port nocą', nodes: [missing, note], edges: [{ id: 'e', from: 'n', to: 'b', label: 'ślad' }] }
  const { submit, saves, visits } = await attach(t, [{ rev: 3, state: empty }, { rev: 5, state }], 1)
  await submit()
  assert.deepEqual(visits, [['boards', board.id]])
  assert.deepEqual(saves.map(s => [s.id, s.rev]), [['port', 3], ['port', 5]])
  const added = saves[1].state.nodes.at(-1)
  assert.equal(added.cardId, card.id)
  assert.deepEqual(saves[1].state, { ...state, nodes: [missing, note, added] })
  for (const n of state.nodes) {
    assert.ok(Math.abs(added.x - n.x) >= WIDTH || Math.abs(added.y - n.y) >= HEIGHT)
  }
})

for (const conflicts of [0, 1]) {
  test('obecna karta otwiera tablicę bez powielenia' + (conflicts ? ' po konflikcie' : ''), async t => {
    const versions = [{ rev: 2, state: { ...empty, nodes: [pinned] } }]
    if (conflicts) versions.unshift({ rev: 1, state: empty })
    const { submit, saves, visits, messages } = await attach(t, versions, conflicts)
    await submit()
    assert.equal(saves.length, conflicts)
    assert.deepEqual(visits, [['boards', board.id]])
    assert.match(messages[0], /już na tablicy/)
  })
}

test('drugi konflikt zatrzymuje automatyczne próby i pozwala ponowić zapis ręcznie', async t => {
  const versions = [1, 2, 3].map(rev => ({ rev, state: empty }))
  const { d, form, error, submit, saves, visits } = await attach(t, versions, 2)
  await submit()
  assert.ok(d.open && !form.inert)
  assert.match(error.textContent, /ponownie/)
  assert.equal(saves.length, 2)
  assert.deepEqual(visits, [])
  await submit()
  assert.deepEqual(saves.map(s => s.rev), [1, 2, 3])
  assert.deepEqual(visits, [['boards', board.id]])
})

test('po archiwizacji na drugim urządzeniu formularz pozostaje otwarty bez zapisu', async t => {
  const { d, error, submit, saves, visits } = await attach(t, [{ rev: 2, archived: true, state: empty }])
  await submit()
  assert.ok(d.open)
  assert.match(error.textContent, /archiwum/)
  assert.deepEqual(saves, [])
  assert.deepEqual(visits, [])
})
