import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { atlasCamera } from '../public/atlas-camera.js'

function openMap(t) {
  const { window } = new JSDOM(`<main>
    <div class="atlas-surface"><div class="mapframe"><img></div></div>
    <button data-zoom="0"></button></main>`)
  const previous = globalThis.window
  globalThis.window = window
  const stage = window.document.querySelector('main')
  const surface = stage.querySelector('.atlas-surface')
  const frame = stage.querySelector('.mapframe')
  const img = frame.querySelector('img')
  const label = stage.querySelector('button')
  Object.defineProperties(stage, { clientWidth: { value: 400 }, clientHeight: { value: 200 } })
  Object.defineProperties(img, { naturalWidth: { value: 1600 }, naturalHeight: { value: 800 } })
  const rect = { left: 80, top: 24 }
  surface.getBoundingClientRect = () => rect
  // JSDOM nie rejestruje syntetycznych wskaźników jako aktywnych.
  surface.setPointerCapture = () => {}
  const camera = atlasCamera(stage, () => {})
  t.after(() => {
    camera.stop()
    window.close()
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  })
  const load = (file = 'map.png') => {
    camera.load({ file }, 'Miasto')
    img.dispatchEvent(new window.Event('load'))
  }
  const wheel = direction => surface.dispatchEvent(new window.WheelEvent('wheel', {
    cancelable: true, deltaY: direction * 100, clientX: rect.left + 100, clientY: rect.top + 50
  }))
  const touch = (type, id, x, y = 100) => frame.dispatchEvent(new window.PointerEvent(type, {
    pointerType: 'touch', button: 0, pointerId: id, bubbles: true,
    clientX: rect.left + x, clientY: rect.top + y
  }))
  const position = () => ['left', 'top', 'width', 'height'].map(key => parseFloat(frame.style[key]))
  load()
  return { camera, label, load, wheel, touch, position }
}

test('przyciski atlasu przybliżają do 1200% wokół środka, a zmiana planszy przywraca 100%', t => {
  const { camera, position, label, load } = openMap(t)
  assert.deepEqual(position(), [0, 0, 400, 200])
  camera.zoom(-1)
  assert.equal(label.textContent, '100%')
  for (let i = 0; i < 10; i++) camera.zoom(1)
  assert.equal(label.textContent, '1200%')
  assert.deepEqual(position(), [-2200, -1100, 4800, 2400])
  camera.zoom(0)
  assert.deepEqual(position(), [0, 0, 400, 200])
  camera.zoom(1)
  load('other.png')
  assert.equal(label.textContent, '100%')
  assert.deepEqual(position(), [0, 0, 400, 200])
})

test('kółko zachowuje punkt mapy pod kursorem również przy obu ograniczeniach skali', t => {
  const { wheel, label, position } = openMap(t)
  for (let i = 0; i < 24; i++) wheel(-1)
  assert.equal(label.textContent, '1200%')
  const [x, y, w, h] = position()
  assert.ok(Math.abs(x + w / 4 - 100) < 1e-8)
  assert.ok(Math.abs(y + h / 4 - 50) < 1e-8)
  for (let i = 0; i < 24; i++) wheel(1)
  assert.equal(label.textContent, '100%')
  assert.deepEqual(position(), [0, 0, 400, 200])
})

test('po powiększeniu mapy dwoma palcami można ją przesuwać jednym bez skoku położenia', t => {
  const { camera, touch, label, position } = openMap(t)
  touch('pointerdown', 1, 150)
  touch('pointerdown', 2, 160)
  touch('pointermove', 2, 270)
  assert.equal(label.textContent, '1200%')
  assert.deepEqual(position(), [-1650, -1100, 4800, 2400])
  touch('pointerup', 2, 270)
  assert.ok(camera.moving())
  touch('pointermove', 1, 180, 118)
  assert.deepEqual(position(), [-1620, -1082, 4800, 2400])
  touch('pointerup', 1, 180, 118)
  assert.equal(camera.moving(), false)
})
