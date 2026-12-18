import test from 'node:test'
import assert from 'node:assert/strict'
import { createIndex, fold } from '../public/links.js'

const port = { id: 'p', title: 'Port', path: 'Region/Miasta/Przystań.md', aliases: ['Przystań', 'Północ'] }
const guild = { id: 'g', title: 'Gildia', path: 'Frakcje/Gildia.md', aliases: ['Cech'] }
const source = { id: 's', title: 'Sesja', path: 'Sesje/Sesja.md' }

test('wyszukiwanie pomija polskie znaki, rozpoznawanie linków je zachowuje', () => {
  assert.equal(fold('Zażółć GĘŚLĄ jaźń'), 'zazolc gesla jazn')
  assert.equal(fold('ŁÓDŹ'.normalize('NFD')), 'lodz')
  assert.equal(fold(null), '')
  const { resolve } = createIndex([port])
  assert.equal(resolve('Północ'.normalize('NFD')), port)
  assert.equal(resolve('Polnoc'), null)
})

test('rozpoznaje tytuły, ścieżki, aliasy, sekcje i lokalne odsyłacze', () => {
  const { byId, resolve } = createIndex([port, source])
  assert.equal(byId.get('s'), source)
  for (const target of [
    'Port', ' PRZYSTAŃ.md ', 'PÓŁNOC#Opis|Port', 'Region/Miasta/Przystań',
    '/Region/Miasta/Przystań.md', 'Miasta/Przystań', 'Region\\Miasta\\Przystań.md',
    '../Region/Miasta/Przystań', 'Północ\\|etykieta',
  ]) assert.equal(resolve(target, 's'), port, target)
  assert.equal(resolve('#uwagi', 's'), source)
  assert.equal(resolve('./Przystań.md', 's'), null)
  assert.equal(resolve('../../Region/Miasta/Przystań.md', 's'), null)
  assert.equal(resolve(''), null)
})

test('łącza z opisu, zagnieżdżonych metadanych, dalszych kroków i relacji tworzą graf kierunkowy', () => {
  const session = {
    ...source,
    body: '[[Port#Brama|tu]] oraz [[Port]] i [[Sesja]]. [[#opis]] [[ ]] [[]] [[|etykieta]]',
    meta: { lokacje: ['[[Przystań]]', { frakcja: '[[Cech]]' }], liczba: 1, puste: null },
    next: '[[Wyprawa]]',
    related: ['p', 'p', 's', 'z', 'nieistniejące-id'],
  }
  const { links, backlinks, missing } = createIndex([
    session, port, guild, { id: 'w', title: 'Wyprawa' }, { id: 'z', title: 'Zamek' },
  ])
  assert.deepEqual(links.get('s'), new Set(['p', 'g', 'w', 'z']))
  for (const id of links.get('s')) {
    assert.deepEqual(backlinks.get(id), new Set(['s']))
    assert.deepEqual(links.get(id), new Set())
  }
  assert.deepEqual(backlinks.get('s'), new Set())
  assert.deepEqual(missing.get('s'), [])
})

test('pomija kod i zapytania, zachowuje linki tabelaryczne oraz unikalne braki', () => {
  const body = [
    '| [[Cech\\|Gildia]] | [[Brak\\|tekst]] |',
    '`[[kod]]` oraz ``[[fragment z ` wewnątrz]]`` i [[Port]]',
    '```dataview', 'FROM [[pominięte]]', '```',
    '> ```dataviewjs', '> [[pominięte]]', '> ```',
    '~~~~js', '~~~', '[[kod]]', '~~~~',
    '    [[blok kodu]]', '\\[[literalny]]',
    '[[Brak#Opis|etykieta]] [[Drugi brak]] [[Brak]]',
    '```', '[[niedomknięty kod]]',
  ].join('\n')
  const { links, missing } = createIndex([{ ...source, body }, port, guild])
  assert.deepEqual(links.get('s'), new Set(['g', 'p']))
  assert.deepEqual(missing.get('s'), ['Brak', 'Drugi brak'])
})

test('przy wieloznaczności wymaga doprecyzowania, preferuje ścieżkę i właściwy tytuł', () => {
  const a = { id: 'a', title: 'Wieża', path: 'Północ/Wieża.md', aliases: ['Strażnica', 'Port'] }
  const b = { id: 'b', title: 'Wieża', path: 'Południe/Wieża.md', aliases: ['Strażnica'] }
  const c = { id: 'c', title: 'Dom', path: 'Północ/Dom.md' }
  for (const pair of [[a, b], [b, a]]) {
    const { resolve, links, missing } = createIndex([
      { ...source, body: '[[Strażnica]] [[Wieża]] [[Południe/Wieża]]' }, port, c, ...pair,
    ])
    assert.equal(resolve('Strażnica', 'c'), null)
    assert.equal(resolve('Wieża', 's'), null)
    assert.equal(resolve('Wieża', 'c'), a)
    assert.equal(resolve('Port', 's'), port)
    assert.deepEqual(links.get('s'), new Set(['b']))
    assert.deepEqual(missing.get('s'), ['Strażnica', 'Wieża'])
  }
})
