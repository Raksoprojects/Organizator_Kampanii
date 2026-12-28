import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { JSDOM } from 'jsdom'
import { application } from '../server/app.mjs'
import { saveImage } from '../server/images.mjs'
import { editor } from '../public/editor.js'
import { newMap } from '../public/atlas-catalog.js'

const MiB = 1024 * 1024
const asImage = data => 'data:image/png;base64,' + data.toString('base64')

// Używamy lokalnego strumienia żądania, aby nie wysyłać wielkich plików przez sieć.
function fixture(t) {
  const tmp = resolve('.tmp')
  mkdirSync(tmp, { recursive: true })
  assert.ok(lstatSync(tmp).isDirectory())
  const prefix = join(tmp, 'large-maps-')
  const folder = mkdtempSync(prefix)
  const db = new DatabaseSync(':memory:')
  const handle = application(db, folder)
  t.after(() => {
    db.close()
    assert.ok(resolve(folder).startsWith(prefix))
    rmSync(folder, { recursive: true, force: true })
  })
  function client() {
    let cookie
    return async (path, data, status = 200) => {
      const req = Readable.from([Buffer.from(JSON.stringify(data))])
      req.method = 'POST'
      req.url = '/api/' + path
      req.socket = { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1', localPort: 4310 }
      req.headers = { host: '127.0.0.1:4310', 'content-type': 'application/json', 'x-kroniki': '1', cookie }
      let result
      const res = {
        statusCode: 200,
        setHeader(key, value) { if (key === 'Set-Cookie') cookie = value.split(';')[0] },
        end(value) { result = JSON.parse(value) },
      }
      await handle(req, res)
      assert.equal(res.statusCode, status, result.error || path)
      return result
    }
  }
  return { folder, client }
}

test('tylko MG może przesłać mapę do 16 MiB, a zapis zachowuje wszystkie bajty', async t => {
  const { folder, client } = fixture(t)
  const gm = client(), player = client()
  await gm('setup', { login: 'Mistrz', password: 'Hasło testowe MG' })
  const credentials = { login: 'Gracz', password: 'Hasło testowe gracza' }
  await gm('player', credentials)
  await player('login', credentials)
  await client()('image', { map: true }, 401)
  await player('image', { map: true }, 403)

  const bytes = Buffer.alloc(16 * MiB + 1)
  Buffer.from('89504e470d0a1a0a', 'hex').copy(bytes)
  const exact = bytes.subarray(0, 16 * MiB)
  const { file } = await gm('image', { image: asImage(exact), map: true })
  assert.ok(readFileSync(join(folder, 'files', file)).equals(exact))
  assert.throws(() => saveImage(folder, asImage(bytes), { map: true }), /16 MiB/)
  const large = { image: asImage(bytes.subarray(0, 9 * MiB)) }
  assert.match((await gm('image', large, 400)).error, /8 MiB/)
  assert.throws(() => saveImage(folder, large.image, { map: 'true' }), /8 MiB/)
  await gm('entry', { ...large, map: true }, 413)
})

test('nowa mapa i edytor używają wyższego limitu wyłącznie dla aktualnego rodzaju Mapa', async t => {
  const { window } = new JSDOM('<main></main>')
  window.lucide = { createIcons() {} }
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  for (const key of ['window', 'document']) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key)
    globalThis[key] = window[key]
    t.after(() => saved ? Object.defineProperty(globalThis, key, saved) : delete globalThis[key])
  }
  t.after(() => window.close())
  const upload = t.mock.fn(async () => 'a'.repeat(64) + '.png')
  const ctx = { scope: 'world', entries: [], upload, createMap() {} }
  const image = { name: 'Miasto.png', size: 16 * MiB, type: 'image/png' }
  const atlas = newMap(ctx).querySelector('form')
  atlas.elements.title.value = 'Miasto'
  Object.defineProperty(atlas.elements.picture, 'files', { value: [image] })
  await atlas.onsubmit({ preventDefault() {} })
  assert.deepEqual(upload.mock.calls[0].arguments, [image, { map: true }])

  editor({ kind: 'notatka' }, ctx)
  const form = document.querySelector('.ke-form')
  const { images, kind } = form.elements
  const limit = form.querySelector('[data-image-limit]')
  Object.defineProperty(images, 'files', { value: [image] })
  assert.equal(limit.textContent, '8')
  images.onchange()
  assert.match(form.querySelector('[data-upload-error]').textContent, /8 MiB/)
  assert.equal(upload.mock.callCount(), 1)
  kind.value = 'mapa'
  kind.dispatchEvent(new window.Event('change'))
  assert.equal(limit.textContent, '16')
  images.onchange()
  await t.waitFor(() => assert.ok(form.querySelector('.ke-image')))
  assert.deepEqual(upload.mock.calls[1].arguments, [image, { map: true }])
})
