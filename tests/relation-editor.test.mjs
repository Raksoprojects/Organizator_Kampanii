import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { JSDOM } from 'jsdom'
import { createIndex } from '../public/links.js'
import { relationEditor } from '../public/relation-editor.js'

const cards = [
  { id: 'a', title: 'Ada', kind: 'bn', aliases: ['Lis', 'Biała Łania'] },
  { id: 'b', title: 'Bruno', kind: 'bg', aliases: 'Lis' },
  { id: 'c', title: 'Celina', kind: 'bn' },
  { id: 'g', title: 'Gildia', kind: 'frakcja' },
  { id: 's', title: 'Straż', kind: 'frakcja' },
  { id: 'm', title: 'Miasto', kind: 'lokacja' },
  { id: 'x', title: 'Usunięty', kind: 'bn', deleted: true }
]

function openEditor(t, initial = {}, entries = cards, save = () => {}) {
  const { window } = new JSDOM()
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const original = { window: globalThis.window, document: globalThis.document }
  Object.assign(globalThis, { window, document: window.document })
  t.after(() => {
    window.close()
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key]
      else globalThis[key] = value
    }
  })

  const writes = []
  const dialog = relationEditor({ entries, index: createIndex(entries) }, initial, edge => {
    writes.push(edge)
    return save(edge)
  })
  const find = selector => dialog.querySelector(selector)
  const { kind, from, to, note } = find('form').elements
  const side = field => field.closest('[data-side]')
  const options = field => [...side(field).querySelectorAll('[data-pick]')]
  const ids = field => options(field).map(button => button.dataset.pick)
  const enter = field => field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
  function fill(field, value) {
    field.value = value
    field.dispatchEvent(new window.Event(field === kind ? 'change' : 'input', { bubbles: true }))
  }
  return { dialog, find, kind, from, to, note, side, options, ids, enter, fill, writes,
    submit: find('[type=submit]'), swap: find('[data-swap]') }
}

test('nowa relacja wymaga dwóch różnych kart i pozwala wybrać osobę po aliasie bez polskich znaków', async t => {
  const { dialog, from, to, note, ids, enter, fill, writes, submit } = openEditor(t, { kind: 'parent' })
  assert.equal(document.activeElement, from)
  assert.deepEqual(ids(from), ['a', 'b', 'c'])
  assert.ok(submit.disabled)
  fill(from, '  LANIA  biala ')
  assert.deepEqual(ids(from), ['a'])
  enter(from)
  assert.equal(from.value, 'Ada')
  assert.equal(document.activeElement, to)
  assert.deepEqual(ids(to), ['b', 'c'])
  fill(to, 'lis')
  assert.ok(submit.disabled)
  enter(to)
  assert.equal(to.value, 'Bruno')
  assert.equal(document.activeElement, note)
  fill(note, 'Tajemnica rodu')
  submit.click()
  await setImmediate()
  assert.deepEqual(writes, [{ from: 'a', to: 'b', kind: 'parent', note: 'Tajemnica rodu' }])
  assert.equal(dialog.open, false)
})

test('edycja zachowuje identyfikator i pozwala odwrócić kierunek oraz zmienić kartę', async t => {
  const edge = { id: 'ab', kind: 'adopt', from: 'a', to: 'b', note: 'Dawno temu' }
  const { kind, from, to, note, side, ids, options, fill, swap, submit, writes } = openEditor(t, edge)
  assert.deepEqual([kind.value, from.value, to.value, note.value], ['adopt', 'Ada', 'Bruno', 'Dawno temu'])
  assert.equal(swap.hidden, false)
  swap.click()
  assert.deepEqual([from.value, to.value], ['Bruno', 'Ada'])
  side(to).querySelector('[data-change]').click()
  assert.ok(submit.disabled)
  assert.deepEqual(ids(to), ['a', 'c'])
  options(to)[1].click()
  fill(note, 'Po wojnie')
  submit.click()
  await setImmediate()
  assert.deepEqual(writes, [{ id: 'ab', kind: 'adopt', from: 'b', to: 'c', note: 'Po wojnie' }])
})

test('zmiana rodzaju zachowuje pasujące karty i przenosi osobę do roli członka frakcji', t => {
  const { kind, from, to, ids, options, fill, swap, submit } = openEditor(t, { kind: 'parent', from: 'a' })
  fill(kind, 'member')
  assert.deepEqual([from.value, to.value], ['', 'Ada'])
  assert.deepEqual(ids(from), ['g', 's'])
  assert.ok(submit.disabled)
  assert.ok(swap.hidden)
  options(from)[0].click()
  fill(kind, 'leader')
  assert.deepEqual([from.value, to.value], ['Gildia', 'Ada'])
  assert.equal(submit.disabled, false)
  assert.ok(swap.hidden)
  fill(kind, 'branch')
  assert.equal(to.value, '')
  assert.deepEqual(ids(to), ['s'])
  assert.ok(submit.disabled)
  assert.equal(swap.hidden, false)
  options(to)[0].click()
  fill(kind, 'ally')
  assert.deepEqual([from.value, to.value], ['Gildia', 'Straż'])
  assert.ok(swap.hidden)
  fill(kind, 'sibling')
  assert.deepEqual([from.value, to.value], ['', ''])
  assert.deepEqual(ids(from), ['a', 'b', 'c'])
  assert.deepEqual(ids(to), ['a', 'b', 'c'])
  assert.ok(swap.hidden)
  assert.ok(submit.disabled)
})

test('wiele wyników można przeglądać stronami, a Enter przy niejednoznacznym aliasie nie wybiera karty', t => {
  const entries = Array.from({ length: 30 }, (_, i) => ({
    id: String(i), title: 'Osoba ' + i, kind: 'bn', aliases: i < 2 ? ['Wilk'] : []
  }))
  const { from, side, options, ids, enter, fill } = openEditor(t, { kind: 'parent' }, entries)
  const prev = side(from).querySelector('[data-prev]')
  const next = side(from).querySelector('[data-next]')
  assert.ok(prev.disabled)
  assert.equal(next.hidden, false)
  const first = ids(from)
  next.click()
  assert.equal(document.activeElement, options(from)[0])
  prev.click()
  assert.deepEqual(ids(from), first)
  const seen = [...first]
  while (!next.disabled && seen.length < entries.length) {
    next.click()
    const page = ids(from)
    assert.ok(page.length, 'Następna strona powinna zawierać karty')
    seen.push(...page)
  }
  assert.deepEqual(seen, entries.map(e => e.id))
  assert.ok(next.disabled)
  fill(from, 'wilk')
  assert.deepEqual(ids(from), ['0', '1'])
  assert.ok(next.hidden)
  enter(from)
  assert.equal(document.activeElement, options(from)[0])
  assert.equal(from.value, 'wilk')
  fill(from, 'brak takiej osoby')
  assert.deepEqual(ids(from), [])
  assert.match(side(from).querySelector('[role=status]').textContent, /Brak wyników/)
})

test('błąd zapisu zostawia dane do ponowienia, a trwającego zapisu nie można zdublować', async t => {
  const pending = Promise.withResolvers()
  const edge = { id: 'ab', kind: 'parent', from: 'a', to: 'b', note: '' }
  const { dialog, find, from, to, note, kind, fill, submit, writes } = openEditor(t, edge, cards,
    () => writes.length === 1 ? pending.promise : undefined)
  fill(kind, 'adopt')
  fill(note, 'Zmieniona treść')
  submit.click()
  assert.ok(submit.disabled)
  assert.ok(find('[data-cancel]').disabled)
  assert.ok(find('[data-close]').disabled)
  submit.click()
  assert.equal(writes.length, 1)
  const message = 'Konflikt <img src=x>'
  pending.reject(new Error(message))
  await setImmediate()
  assert.ok(dialog.open)
  assert.equal(find('[role=alert]').textContent, message)
  assert.equal(find('img'), null)
  assert.deepEqual([kind.value, from.value, to.value, note.value], ['adopt', 'Ada', 'Bruno', 'Zmieniona treść'])
  assert.equal(find('[data-cancel]').disabled, false)
  assert.equal(find('[data-close]').disabled, false)
  submit.click()
  await setImmediate()
  const updated = { ...edge, kind: 'adopt', note: 'Zmieniona treść' }
  assert.deepEqual(writes, [updated, updated])
  assert.equal(dialog.open, false)
})

test('znaczniki i cudzysłowy w danych kart oraz notatce są wyświetlane jako tekst', async t => {
  const card = { id: 'a" data-test="x', kind: 'bn', title: '<img src=x> & "Jan"', aliases: ['<b>Lis</b>'] }
  const text = '</textarea><img src=x>'
  const { from, note, find, options, submit, writes } = openEditor(t,
    { kind: 'parent', to: 'b', note: text }, [card, cards[1]])
  const [button] = options(from)
  assert.ok(button.textContent.includes(card.title))
  assert.ok(button.textContent.includes(card.aliases[0]))
  assert.equal(find('img, b, [data-test]'), null)
  assert.equal(note.value, text)
  button.click()
  assert.equal(from.value, card.title)
  submit.click()
  await setImmediate()
  assert.deepEqual(writes, [{ from: card.id, to: 'b', kind: 'parent', note: text }])
})
