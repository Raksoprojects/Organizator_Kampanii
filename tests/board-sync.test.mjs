import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { showBoards } from '../public/boards.js'

const note = { id: 'list', kind: 'note', title: 'List', text: 'Pieczęć', color: 'gold', x: 0, y: 0 }
const initial = { title: 'Port', nodes: [note], edges: [] }
const scope = 'świat', id = 'port'

async function setup(t) {
  const { window } = new JSDOM('<main></main>')
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
  window.HTMLDialogElement.prototype.close ??= function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const originals = Object.getOwnPropertyDescriptors(globalThis)
  for (const key of ['window', 'document']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: window[key] })
  }
  // Każdy zapis w teście uruchamiamy jawnie przez flush().
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const list = '/api/boards?scope=' + encodeURIComponent(scope)
  const reads = [], saves = [], visits = []
  let board = { id, rev: 1, state: initial }, delay
  function changeElsewhere() {
    board = { id, rev: 2, state: { title: 'Przystań', nodes: [{ ...note, text: 'Nowy ślad' }], edges: [] } }
  }
  function delayNextRead() {
    delay = Promise.withResolvers()
    return delay.resolve
  }
  const ctx = {
    scope, active: () => true,
    go: (...args) => visits.push(args),
    async api(url, data) {
      if (url === list) return [{ id, rev: board.rev }]
      if (url === list + '&id=' + id) {
        const snapshot = structuredClone(board)
        reads.push(snapshot.rev)
        const pending = delay
        delay = undefined
        if (pending) await pending.promise
        return snapshot
      }
      assert.equal(url, '/api/boards')
      saves.push(structuredClone(data))
      if (!data.id) return { id: 'kopia', rev: 1 }
      if (data.rev !== board.rev) throw Object.assign(Error('Konflikt wersji'), { status: 409 })
      board = { id, rev: board.rev + 1, state: structuredClone(data.state) }
      return { id, rev: board.rev }
    }
  }
  const find = selector => window.document.querySelector(selector)
  const view = showBoards(find('main'), ctx, id)
  t.after(() => {
    view.stop()
    window.close()
    for (const key of ['window', 'document']) {
      if (originals[key]) Object.defineProperty(globalThis, key, originals[key])
      else delete globalThis[key]
    }
  })
  await setImmediate()
  assert.equal(find('h1')?.textContent, initial.title)
  async function rename() {
    find('[data-wb="rename"]').click()
    const form = find('dialog form')
    form.elements.title.value = 'Mój szkic'
    form.requestSubmit()
    await setImmediate()
    assert.equal(find('dialog[open]'), null)
    assert.equal(view.dirty(), true)
  }
  return { view, find, reads, saves, visits, changeElsewhere, delayNextRead, rename }
}

test('check pobiera zmienioną tablicę, zachowuje przybliżenie i aktualizuje wersję zapisu', async t => {
  const { view, find, reads, saves, changeElsewhere, rename } = await setup(t)
  find('[data-wb="in"]').click()
  const zoom = find('.wb-zoom output').textContent
  changeElsewhere()
  await view.check()
  assert.equal(find('h1').textContent, 'Przystań')
  assert.equal(find('[data-node] small').textContent, 'Nowy ślad')
  assert.equal(find('.wb-zoom output').textContent, zoom)
  assert.equal(view.dirty(), false)
  await view.check()
  assert.deepEqual(reads, [1, 2])
  await rename()
  await view.flush()
  assert.equal(saves[0].rev, 2)
  assert.equal(saves[0].state.nodes[0].text, 'Nowy ślad')
})

test('check nie zastępuje niezapisanych zmian wersją z drugiego urządzenia', async t => {
  const { view, find, reads, saves, changeElsewhere, rename } = await setup(t)
  await rename()
  changeElsewhere()
  await view.check()
  assert.equal(find('h1').textContent, 'Mój szkic')
  assert.equal(find('[data-node] small').textContent, note.text)
  assert.equal(view.dirty(), true)
  assert.deepEqual(reads, [1])
  assert.deepEqual(saves, [])
})

test('szybkie kopiowanie najpierw zapisuje zmiany oryginału', async t => {
  const { find, saves, visits, rename } = await setup(t)
  await rename()
  find('[data-wb="copy"]').click()
  find('dialog form').requestSubmit()
  await setImmediate()
  assert.deepEqual(saves.map(row=>[row.id,row.rev,row.state.title]), [
    [id,1,'Mój szkic'], [undefined,0,'Kopia · Mój szkic']
  ])
  assert.deepEqual(visits,[['boards','kopia']])
})

test('zmiany katalogu nie zerują cofania, skali i zaznaczenia tablicy', async t => {
  const { view, find, rename } = await setup(t)
  await rename()
  await view.flush()
  find('[data-wb="in"]').click()
  find('[data-node]').click()
  view.refresh({scope})
  assert.equal(find('.wb-zoom output').textContent, '125%')
  assert.equal(find('[data-node]').getAttribute('aria-pressed'),'true')
  find('[data-wb="undo"]').click()
  assert.equal(find('h1').textContent,initial.title)
})

test('po konflikcie 409 można zachować lokalny szkic jako oddzielną tablicę', async t => {
  const { view, find, saves, visits, changeElsewhere, rename } = await setup(t)
  await rename()
  changeElsewhere()
  await assert.rejects(view.flush(), { status: 409 })
  assert.equal(view.dirty(), true)
  assert.equal(find('.wb-error').hidden, false)
  assert.equal(find('[data-wb="retry"]'), null)
  assert.deepEqual(visits, [])
  find('.wb-error [data-wb="copy"]').click()
  const form = find('dialog form')
  assert.equal(form.elements.title.value, 'Kopia · Mój szkic')
  form.requestSubmit()
  await setImmediate()
  assert.deepEqual(saves, [
    { scope, op: 'save', id, rev: 1, state: { ...initial, title: 'Mój szkic' } },
    { scope, op: 'save', rev: 0, state: { ...initial, title: 'Kopia · Mój szkic' } }
  ])
  assert.deepEqual(visits, [['boards', 'kopia']])
  assert.equal(view.dirty(), false)
})

for (const saved of [false, true]) {
  test('spóźniony odczyt nie nadpisuje ' + (saved ? 'już zapisanej' : 'niezapisanej') + ' edycji', async t => {
    const { view, find, reads, changeElsewhere, delayNextRead, rename } = await setup(t)
    changeElsewhere()
    const release = delayNextRead()
    const first = view.check()
    await setImmediate()
    assert.deepEqual(reads, [1, 2])
    // Drugi odczyt może zdążyć przed pierwszym i umożliwić zapis wersji 3.
    if (saved) await view.check()
    await rename()
    if (saved) await view.flush()
    release()
    await first
    assert.equal(find('h1').textContent, 'Mój szkic')
    assert.equal(view.dirty(), !saved)
    assert.equal(find('[data-node] small').textContent, saved ? 'Nowy ślad' : note.text)
  })
}
