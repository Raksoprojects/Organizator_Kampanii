import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createAuth, plainFragment } from '../server/auth.mjs'

const password = 'hasło do testów'
function fixture(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const auth = createAuth(db)
  assert.equal(auth.hasOwner(), false)
  const gm = auth.setup('Mistrz', password)
  return { db, auth, gm }
}

test('one owner, public identity only, independent sessions, expiration and logout', t => {
  const { db, auth, gm } = fixture(t)
  assert.equal(createAuth(db).hasOwner(), true)
  assert.deepEqual(gm, { id: gm.id, role: 'gm', login: 'Mistrz' })
  assert.throws(() => auth.setup('Inny', password), { status: 409 })
  assert.throws(() => auth.login('Mistrz', 'złe hasło'), { status: 401 })
  assert.throws(() => auth.login('Brak', password), { status: 401 })
  const first = auth.login('  MISTRZ ', password)
  const second = auth.login('mistrz', password)
  assert.deepEqual(first.user, gm)
  assert.notEqual(first.token, second.token)
  assert.ok(db.prepare('SELECT digest FROM auth_sessions').all().every(row => row.digest !== first.token))
  assert.deepEqual(auth.user(first.token), gm)
  auth.logout(first.token)
  assert.equal(auth.user(first.token), null)
  assert.deepEqual(auth.user(second.token), gm)
  db.exec('UPDATE auth_sessions SET expires = 1')
  assert.equal(auth.user(second.token), null)
  assert.equal(auth.user(), null)
  assert.equal(auth.user(''), null)
})

test('names, password validation, admin-only access, password rotation and removal', t => {
  const { db, auth, gm } = fixture(t)
  const player = auth.addPlayer(gm, 'Łowca', password)
  assert.deepEqual(auth.players(gm), [{ id: player.id, login: 'Łowca', role: 'player' }])
  assert.throws(() => auth.addPlayer(gm, 'ŁOWCA', password), { status: 409 })
  assert.throws(() => auth.addPlayer(gm, 'Imię', 'za krótkie'.slice(0, 9)), { status: 400 })
  assert.throws(() => auth.addPlayer(gm, ' ', password), { status: 400 })
  assert.throws(() => auth.removePlayer(gm, gm.id), { status: 404 })
  assert.throws(() => auth.resetPassword(gm, gm.id, password), { status: 404 })
  assert.throws(() => auth.players(player), { status: 403 })
  assert.throws(() => auth.players({ ...player, role: 'gm' }), { status: 403 })
  assert.throws(() => auth.addPlayer(player, 'Gracz', password), { status: 403 })
  assert.throws(() => auth.resetPassword(player, player.id, password), { status: 403 })
  assert.throws(() => auth.removePlayer(player, player.id), { status: 403 })
  assert.throws(() => auth.publish(player, {}), { status: 403 })
  assert.throws(() => auth.shares(null), { status: 403 })
  assert.throws(() => auth.revoke(player, 'x'), { status: 403 })
  const rows = db.prepare('SELECT salt, password_hash FROM auth_users').all()
  assert.notDeepEqual(rows[0].salt, rows[1].salt)
  assert.notDeepEqual(rows[0].password_hash, rows[1].password_hash)
  const session = auth.login('łowca', password)
  const replacement = 'nowe hasło do testów'
  auth.resetPassword(gm, player.id, replacement)
  assert.equal(auth.user(session.token), null)
  assert.throws(() => auth.login('łowca', password), { status: 401 })
  const newSession = auth.login('łowca', replacement)
  assert.deepEqual(auth.user(newSession.token), player)
  auth.removePlayer(gm, player.id)
  assert.equal(auth.user(newSession.token), null)
  assert.deepEqual(auth.players(gm), [])
  assert.throws(() => auth.shares(player), { status: 403 })
})

test('plain text preview drops link destinations, block references and markup', () => {
  assert.equal(plainFragment('## **List**\r\n\r\n> [[Karty/Alma.md#Ukryte|Kapitanka]] ^blok'), 'List\n\nKapitanka')
  assert.equal(plainFragment('[[Karty/Alma.md#Ukryte]] i [[Prawdziwe\\|Inne]]'), 'Alma i Inne')
  assert.equal(plainFragment('[Tablica](https://example.org/tajne "Niewidoczny tytuł")'), 'Tablica')
  for (const fragment of [
    'Witaj\n> [!sekret]- prawda', '> > [!SeKrEt]+', '> [!warning] Dalej — materiał dla MG',
    '---\ntyp: notes\n---\nOpis', 'aliases: [Ktoś]', '%% komentarz %%', '![obraz](plik.png)',
    '![[Obrazek]]', '[[Prawdziwe|Ucięte', '<!-- ukryte -->', '<details>Ukryte</details>',
    '```dataviewjs\nfoo\n```', '[rola:: lokaj]', '[Wiadomość][odnośnik]', '[przypis]: tajne',
    '[tajne](https://link.pl/ukryte(1))', 'obsidian://open?file=plik'
  ]) assert.throws(() => plainFragment(fragment), { status: 400 }, fragment)
})

test('only explicit recipients see their plain copies and each grant can be revoked independently', t => {
  const { auth, gm } = fixture(t)
  const one = auth.addPlayer(gm, 'Jeden', password)
  const two = auth.addPlayer(gm, 'Dwa', password)
  const input = {
    campaignId: 'kampania', entryId: 'wpis', playerIds: [one.id],
    title: '[[Ukryty tytuł|List]]', body: 'Widziano **[[Ktoś|kogoś]]**.'
  }
  assert.throws(() => auth.publish(gm, { ...input, body: '> [!sekret] Treść' }), { status: 400 })
  assert.throws(() => auth.publish(gm, { ...input, title: '%%zastrzeżone%%' }), { status: 400 })
  assert.throws(() => auth.publish(gm, { ...input, playerIds: [] }), { status: 400 })
  assert.throws(() => auth.publish(gm, { ...input, playerIds: [one.id, gm.id] }), { status: 404 })
  assert.deepEqual(auth.shares(gm), [])
  const [copy] = auth.publish(gm, input)
  input.body = 'Tylko dla MG'
  assert.deepEqual(auth.shares(one), [{ title: 'List', body: 'Widziano kogoś.', created: copy.created, id: copy.id }])
  assert.deepEqual(auth.shares(two), [])
  assert.deepEqual(auth.shares(gm), [copy])
  const pair = auth.publish(gm, { ...input, body: 'Razem', playerIds: [one.id, one.id, two.id] })
  assert.equal(pair.length, 2)
  assert.notEqual(pair[0].id, pair[1].id)
  assert.equal(auth.shares(one).length, 2)
  assert.equal(auth.shares(two).length, 1)
  auth.revoke(gm, pair[0].id)
  assert.equal(auth.shares(one).length, 1)
  assert.equal(auth.shares(two).length, 1)
  auth.removePlayer(gm, one.id)
  assert.deepEqual(auth.shares(gm), [pair[1]])
})
