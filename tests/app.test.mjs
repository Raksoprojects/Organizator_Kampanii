import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { application } from '../server/app.mjs'
import { mkdirSync,mkdtempSync,rmSync } from 'node:fs'
import { resolve,sep } from 'node:path'

const owner = { login: 'Mistrz', password: 'hasło do testów MG' }

async function fixture(t) {
  const db = new DatabaseSync(':memory:')
  const tmp=resolve('.tmp')
  mkdirSync(tmp,{recursive:true})
  const folder=mkdtempSync(tmp+sep+'app-tests-')
  const server = createServer(application(db, folder))
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    db.close()
    assert.ok(folder.startsWith(tmp+sep+'app-tests-'))
    rmSync(folder,{recursive:true,force:true})
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port

  function client() {
    let cookie
    async function request(path, data, status = 200) {
      const method = data === undefined ? 'GET' : 'POST'
      const headers = { origin }
      if (cookie) headers.cookie = cookie
      if (method === 'POST') {
        headers['content-type'] = 'application/json'
        headers['x-kroniki'] = '1'
      }
      const response = await fetch(origin + '/api/' + path, {
        method, headers, body: JSON.stringify(data)
      })
      const result = await response.json()
      assert.equal(response.status, status, [method, path, result.error].join(' '))
      if (status >= 400) assert.ok(result.error)
      const issued = response.headers.get('set-cookie')
      if (issued) cookie = issued.split(';')[0]
      return result
    }
    return {
      file: file => fetch(origin + '/api/image?file='+encodeURIComponent(file),{headers:{cookie}}),
      get: (path, status) => request(path, undefined, status),
      post: request,
      state: scope => request('state?scope=' + scope),
      save: (scope, entry, action, status) => request('entry', { scope, entry, action }, status)
    }
  }
  return client
}

test('pierwsze uruchomienie tworzy jedno konto MG i wymaga logowania na drugim urządzeniu', async t => {
  const client = await fixture(t)
  const gm = client(), second = client()
  assert.deepEqual(await gm.get('me'), { setup: true, local: true, user: null })
  await gm.get('campaigns', 401)
  const account = await gm.post('setup', owner)
  assert.equal(account.role, 'gm')
  assert.deepEqual(await gm.get('me'), { setup: false, local: true, user: account })
  await second.post('setup', owner, 409)
  await second.get('shares', 401)
  assert.deepEqual(await second.post('login', owner), account)
  await second.post('logout', {})
  await second.get('campaigns', 401)
  assert.deepEqual(await gm.get('campaigns'), [])
})

test('zmiany i kosz dotyczą jednej kampanii, a konflikt wersji zachowuje nowszy zapis', async t => {
  const client = await fixture(t)
  const gm = client(), phone = client()
  await gm.post('setup', owner)
  await phone.post('login', owner)
  const { id: a } = await gm.post('campaign', { name: 'Północ' })
  const { id: b } = await gm.post('campaign', { name: 'Południe' })
  assert.deepEqual((await phone.get('campaigns')).map(c => c.title), ['Północ', 'Południe'])
  const { id } = await gm.save('world', { kind: 'bn', title: 'Żeglarz', body: 'W porcie' })
  const [base] = (await gm.state('world')).entries
  assert.equal(base.id, id)
  assert.equal(base.scope, 'world')
  assert.deepEqual((await gm.state(a)).entries, [base])
  const initial = await phone.state(a)
  assert.deepEqual(initial.entries, [base])

  await gm.save(a, { ...base, body: 'Na morzu', title: 'Kapitan' })
  const current = await gm.state(a)
  const [local] = current.entries
  assert.ok(current.version > initial.version)
  assert.notEqual(local.version, base.version)
  assert.equal(local.scope, a)
  assert.equal(local.override, true)
  assert.equal(local.body, 'Na morzu')
  assert.deepEqual(local.aliases, ['Żeglarz'])
  await phone.save(a, { ...initial.entries[0], body: 'W domu' }, 'save', 409)
  assert.deepEqual(await phone.state(a), current)

  await gm.save(a, local, 'delete')
  const [removed] = (await phone.state(a)).entries
  assert.equal(removed.id, id)
  assert.equal(removed.deleted, true)
  await gm.save(a, removed, 'save', 400)
  assert.deepEqual((await gm.state('world')).entries, [base])
  assert.deepEqual((await gm.state(b)).entries, [base])
  await phone.save(a, removed, 'restore')
  const [restored] = (await gm.state(a)).entries
  assert.equal(restored.deleted, false)
  assert.equal(restored.body, local.body)
  assert.notEqual(restored.version, local.version)

  await gm.save('world', { ...base, body: 'Na nabrzeżu' })
  assert.equal((await gm.state(b)).entries[0].body, 'Na nabrzeżu')
  assert.deepEqual((await gm.state(a)).entries, [restored])
  await gm.save(a, restored, 'revert')
  assert.deepEqual((await gm.state(a)).entries, (await gm.state('world')).entries)
})

test('po cofnięciu i ponownym utworzeniu wersji kampanii stary zapis jest odrzucany', async t => {
  const client = await fixture(t)
  const gm = client(), phone = client()
  await gm.post('setup', owner)
  await phone.post('login', owner)
  const { id: scope } = await gm.post('campaign', { name: 'Wyprawa' })
  await gm.save('world', { kind: 'lokacja', title: 'Most', body: 'Drewniany' })
  const [base] = (await gm.state('world')).entries
  await gm.save(scope, { ...base, body: 'Zerwany' })
  const [first] = (await phone.state(scope)).entries
  await gm.save(scope, first, 'revert')
  await gm.save(scope, { ...base, body: 'Odbudowany' })
  const current = await gm.state(scope)
  assert.notEqual(current.entries[0].version, first.version)
  await phone.save(scope, { ...first, body: 'Stara zmiana' }, 'save', 409)
  assert.deepEqual(await phone.state(scope), current)
  assert.equal(current.entries[0].body, 'Odbudowany')
})

test('podgląd, publikacja tylko wybranemu graczowi i cofnięcie dostępu do migawki', async t => {
  const client = await fixture(t)
  const gm = client()
  await gm.post('setup', owner)
  async function player(login) {
    const credentials = { login, password: 'hasło testowe ' + login }
    const account = await gm.post('player', credentials)
    const session = client()
    assert.equal(account.role, 'player')
    assert.deepEqual(await session.post('login', credentials), account)
    return { ...session, id: account.id }
  }
  const one = await player('Anna'), two = await player('Jan')
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  await one.post('image',{image},403)
  await gm.post('image',{image:'data:image/png;base64,aW52YWxpZA=='},400)
  const photo=await gm.post('image',{image})
  assert.match(photo.file,/^[a-f0-9]{64}\.png$/)
  assert.deepEqual(await gm.post('image',{image}),photo)
  assert.equal((await one.file(photo.file)).status,403)
  const binary=await gm.file(photo.file)
  assert.equal(binary.headers.get('content-type'),'image/png')
  assert.deepEqual(Buffer.from(await binary.arrayBuffer()),Buffer.from(image.split(',')[1],'base64'))
  const { id: campaignId } = await gm.post('campaign', { name: 'Północ' })
  const { id: entryId } = await gm.save(campaignId, {
    kind: 'lokacja', title: 'Tajny port', body: 'Kamienna brama.\n> [!sekret] Ukryte przejście.'
  })
  const [entry] = (await gm.state(campaignId)).entries
  const draft = {
    campaignId, entryId, playerIds: [one.id],
    title: '**Przystań**', body: 'Kamienna [[Tajny port#Wejście|brama]].'
  }
  for (const route of ['players', 'campaigns', 'state?scope=' + campaignId, 'state?scope=world']) {
    await one.get(route, 403)
  }
  await one.save(campaignId, entry, 'delete', 403)
  await one.post('publish', draft, 403)
  await gm.post('preview', { ...draft, body: entry.body }, 400)
  await gm.post('publish', { ...draft, body: entry.body }, 400)
  await gm.post('publish', { ...draft, campaignId: 'world' }, 404)
  const privateCard = await gm.save(campaignId, {kind:'indeks',title:'Korekta',meta:{tylko_mg:true}})
  await gm.post('publish',{...draft,entryId:privateCard.id},403)
  const preview = await gm.post('preview', draft)
  assert.deepEqual(preview, { title: 'Przystań', body: 'Kamienna brama.' })
  assert.deepEqual(await gm.get('shares'), [])
  assert.deepEqual(await one.get('shares'), [])

  const [share] = await gm.post('publish', draft)
  assert.equal(share.playerId, one.id)
  assert.deepEqual(await gm.get('shares'), [share])
  const visible = [{ ...preview, id: share.id, created: share.created }]
  assert.deepEqual(await one.get('shares'), visible)
  assert.deepEqual(await two.get('shares'), [])
  await gm.save(campaignId, { ...entry, body: 'Zmieniona prywatna treść' })
  await one.post('revoke', { id: share.id }, 403)
  assert.deepEqual(await one.get('shares'), visible)
  await gm.post('revoke', { id: share.id })
  assert.deepEqual(await one.get('shares'), [])
  assert.deepEqual(await gm.get('shares'), [])
})

test('gracz z udostępnionym fragmentem sesji nie może odczytać ani zmienić jej ekranu MG', async t => {
  const client = await fixture(t)
  const gm = client(), player = client(), guest = client()
  await gm.post('setup', owner)
  const login = { login: 'Ewa', password: 'Hasło gracza do testów' }
  const account = await gm.post('player', login)
  await player.post('login', login)
  const { id: scope } = await gm.post('campaign', { name: 'Rzeka' })
  const { id: key } = await gm.save(scope, { kind: 'sesja', title: 'W porcie', status: 'planowana' })
  const fragment = { title: 'Przystań', body: 'Dwa statki przy nabrzeżu.' }
  const [share] = await gm.post('publish', { campaignId: scope, entryId: key, playerIds: [account.id], ...fragment })
  const route = 'screen?scope=' + scope + '&key=' + key
  const state = { gm: 'W ładowni jest szpieg.', report: 'Znaleziono monetę.' }
  const { rev } = await gm.post('screen', { scope, key, rev: 0, state })
  const before = await gm.get(route)
  assert.equal(before.state.gm, state.gm)
  for (const [session, status] of [[guest, 401], [player, 403]]) {
    const denied = await session.get(route, status)
    assert.deepEqual(Object.keys(denied), ['error'])
    await session.post('screen', { scope, key, rev, state: { gm: 'Zmiana' } }, status)
    await session.get('screen?scope=' + scope + '&key=next', status)
  }
  assert.deepEqual(await gm.get(route), before)
  assert.deepEqual(await player.get('shares'), [{ ...fragment, id: share.id, created: share.created }])
})

test('dwa logowania MG synchronizują szkic, konflikt zachowuje nowsze dane i wersję katalogu', async t => {
  const client = await fixture(t)
  const desktop = client(), phone = client()
  await desktop.post('setup', owner)
  await phone.post('login', owner)
  const { id: scope } = await desktop.post('campaign', { name: 'Na trakcie' })
  const { id } = await desktop.save(scope, { kind: 'wątek', title: 'Zaginiony woźnica' })
  const catalog = await phone.state(scope)
  const key = 'next'
  const route = 'screen?scope=' + scope + '&key=' + key
  const initial = await phone.get(route)
  assert.deepEqual(initial, { rev: 0, state: null })
  const state = { items: [id], gm: 'Nocny trop' }
  const saved = await desktop.post('screen', { scope, key, rev: initial.rev, state })
  await phone.post('screen', { scope, key, rev: initial.rev, state: { gm: 'Stary szkic' } }, 409)
  const fresh = await phone.get(route)
  assert.equal(fresh.rev, saved.rev)
  assert.equal(fresh.state.gm, state.gm)
  assert.deepEqual(fresh.state.items, state.items)
  const updated = { ...fresh.state, done: [id], report: 'Odnaleziono wóz.' }
  const next = await phone.post('screen', { scope, key, rev: fresh.rev, state: updated })
  assert.ok(next.rev > fresh.rev)
  assert.deepEqual(await desktop.get(route), { rev: next.rev, state: updated })
  assert.deepEqual(await desktop.get('version'), { version: catalog.version })
  assert.deepEqual(await desktop.state(scope), catalog)
})
