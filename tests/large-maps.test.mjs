import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Readable, Writable } from 'node:stream'
import { finished } from 'node:stream/promises'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
      const req = Readable.from(data === undefined ? [] : [Buffer.from(JSON.stringify(data))])
      req.method = data === undefined ? 'GET' : 'POST'
      req.url = '/api/' + path
      req.socket = { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1', localPort: 4310 }
      req.headers = { host: '127.0.0.1:4310', 'content-type': 'application/json', 'x-kroniki': '1', cookie }
      const headers = {}, chunks = []
      const res = new Writable({ write(chunk, _, done) { chunks.push(chunk); done() } })
      res.statusCode = 200
      res.setHeader = (key, value) => {
        headers[key] = value
        if (key === 'Set-Cookie') cookie = value.split(';')[0]
      }
      await handle(req, res)
      await finished(res)
      const body = Buffer.concat(chunks)
      const result = headers['Content-Type'].startsWith('image/') ? { body, headers } : JSON.parse(body)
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

test('katalog MG używa miniatury tylko gdy istnieje również oryginał, domyślnie zwraca pełną mapę', async t => {
  const { folder, client } = fixture(t)
  const gm = client(), player = client()
  await gm('setup', { login: 'Mistrz', password: 'Hasło testowe MG' })
  const credentials = { login: 'Gracz', password: 'Hasło testowe gracza' }
  await gm('player', credentials)
  await player('login', credentials)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
  const { file } = await gm('image', { image: asImage(png), map: true })
  const original = 'image?file=' + file, preview = original + '&preview=1'
  assert.deepEqual((await gm(preview)).body, png)
  mkdirSync(join(folder, 'previews'))
  const path = join(folder, 'previews', file + '.jpg')
  const jpeg = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==', 'base64')
  writeFileSync(path, jpeg.subarray(0, -2))
  assert.deepEqual((await gm(preview)).body, png)
  writeFileSync(path, jpeg)
  await client()(preview, undefined, 401)
  await player(preview, undefined, 403)
  const result = await gm(preview)
  assert.equal(result.headers['Content-Type'], 'image/jpeg')
  assert.equal(result.headers['Cache-Control'], 'no-store')
  assert.deepEqual(result.body, jpeg)
  assert.deepEqual((await gm(original)).body, png)
  assert.deepEqual((await gm(original + '&preview=0')).body, png)
  rmSync(join(folder, 'files', file))
  await gm(preview, undefined, 404)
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
