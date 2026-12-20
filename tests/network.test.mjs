import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { esc, icon } from '../public/common.js'
import { showPlayers } from '../public/sharing.js'

const network = [
  { name: 'Ethernet', url: 'https://192.0.2.10:4311', qr: 'data:image/png;base64,QQ==', fingerprint: 'AA:01' },
  { name: 'Wi-Fi <dom>', url: 'https://192.0.2.11:4311', qr: 'data:image/png;base64,Qg==', fingerprint: 'BB:02' }
]

async function panel(t, addresses, port = 4310) {
  const { window } = new JSDOM('<main></main>', { url: 'http://127.0.0.1:' + port })
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else delete globalThis.window
    window.close()
  })
  window.lucide = { createIcons() {} }
  const root = window.document.querySelector('main')
  const api = async path => path === '/api/network' ? addresses : []
  await showPlayers(root, { esc, icon, api })
  return root.querySelector('aside')
}

test('panel Wi-Fi pokazuje właściwe kody i kopiuje adres wybranej karty sieciowej', async t => {
  const root = await panel(t, network)
  const cards = root.querySelectorAll('.sh-address')
  assert.equal(cards.length, network.length)
  for (const [i, card] of cards.entries()) {
    const { name, url, qr, fingerprint } = network[i]
    const summary = card.querySelector('summary').textContent
    assert.ok(summary.includes(name))
    assert.ok(summary.includes(url))
    assert.equal(card.querySelector('img').src, qr)
    assert.equal(card.querySelector('code').textContent, fingerprint)
    assert.equal(card.open, i === 0)
  }
  const copied = []
  window.navigator.clipboard = { async writeText(value) { copied.push(value) } }
  cards[1].querySelector('summary').click()
  const copy = cards[1].querySelector('[data-copy-address]')
  copy.click()
  await t.waitFor(() => assert.match(cards[1].querySelector('[role=status]').textContent, /Skopiowano/))
  assert.deepEqual(copied, [network[1].url])
  assert.equal(cards[0].querySelector('[role=status]').textContent, '')
  assert.equal(copy.disabled, false)
})

test('po odmowie dostępu do schowka adres można skopiować ręcznie', async t => {
  const root = await panel(t, network)
  window.navigator.clipboard = { async writeText() { throw Error('Odmowa') } }
  const card = root.querySelector('.sh-address')
  const input = card.querySelector('input[readonly]')
  assert.equal(input.hidden, true)
  card.querySelector('[data-copy-address]').click()
  await t.waitFor(() => assert.equal(input.hidden, false))
  assert.equal(input.value, network[0].url)
  assert.equal(input.selectionStart, 0)
  assert.equal(input.selectionEnd, input.value.length)
  assert.match(card.querySelector('[role=status]').textContent, /ręcznie/)
})

test('demo wyjaśnia ograniczenie do komputera i kieruje do Uruchom.cmd', async t => {
  const root = await panel(t, [], 4312)
  assert.match(root.textContent, /Demo działa tylko na komputerze/)
  assert.match(root.textContent, /Uruchom\.cmd/)
  assert.equal(root.querySelector('img, [data-copy-address]'), null)
})

test('brak adresów w zwykłej aplikacji pokazuje instrukcję wyjścia z trybu lokalnego', async t => {
  const pending = []
  const root = await panel(t, pending)
  assert.match(root.textContent, /--local/)
  assert.match(root.textContent, /Ctrl\+C/)
  assert.match(root.textContent, /Uruchom\.cmd/)
  assert.equal(root.querySelector('img, [data-copy-address]'), null)
  pending.push(network[0])
  root.querySelector('[data-network-retry]').click()
  await t.waitFor(() => assert.equal(window.document.querySelector('.sh-address img')?.src, network[0].qr))
})
