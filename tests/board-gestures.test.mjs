import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { bindGestures, zoomAt } from '../public/board-gestures.js'

function board(t, pointerType = 'mouse') {
  const { window } = new JSDOM('<main><button data-node="a"><span>Karta</span></button></main>')
  t.after(() => window.close())
  const stage = window.document.querySelector('main')
  const label = stage.querySelector('span')
  const rect = { left: 80, top: 35 }
  stage.getBoundingClientRect = () => rect
  // jsdom nie przechwytuje syntetycznych wskaźników.
  const captured = new Set()
  stage.setPointerCapture = id => captured.add(id)
  stage.hasPointerCapture = id => captured.has(id)

  const view = { x: 20, y: -10, scale: 2 }
  const node = { x: 15, y: 25 }
  const saved = [], clicks = []
  const active = bindGestures(stage, {
    view: () => view,
    pan: next => Object.assign(view, next),
    position: id => id === 'a' ? node : undefined,
    move: (card, x, y) => Object.assign(card, { x, y }),
    finish: () => saved.push({ ...node })
  })
  label.addEventListener('click', e => clicks.push(e.detail))
  const click = detail => label.dispatchEvent(new window.MouseEvent('click', {
    bubbles: true, cancelable: true, detail
  }))
  const wheel = deltaY => stage.dispatchEvent(new window.WheelEvent('wheel', {
    cancelable: true, deltaY, clientX: rect.left + 120, clientY: rect.top + 50
  }))
  function pointer(type, id, x, y, target = stage, button = 0) {
    target.dispatchEvent(new window.PointerEvent(type, {
      bubbles: type !== 'pointerleave', pointerType, pointerId: id, button,
      clientX: rect.left + x, clientY: rect.top + y
    }))
    if (['pointerup', 'pointercancel', 'lostpointercapture'].includes(type)) captured.delete(id)
  }
  return { stage, label, view, node, saved, clicks, active, click, wheel, pointer }
}

test('zoomAt utrzymuje punkt pod kursorem także przy granicach skali i przesunięciu', () => {
  const view = Object.freeze({ x: 20, y: -10, scale: 2 })
  // Punkt (50, 30) na tablicy jest widoczny w (120, 50).
  assert.deepEqual(zoomAt(view, 0.5, 120, 50), { x: 70, y: 20, scale: 1 })
  assert.deepEqual(zoomAt(view, 0.01, 120, 50), { x: 115, y: 47, scale: 0.1 })
  assert.deepEqual(zoomAt(view, 5, 120, 50, 8, -4), { x: 3, y: -29, scale: 2.5 })
})

test('Kółko przybliża wokół kursora względem tablicy i nie zmienia widoku w trakcie gestu', t => {
  const { view, wheel, pointer } = board(t)
  assert.equal(wheel(-100), false)
  assert.ok(view.scale > 2)
  assert.ok(Math.abs(view.x + 50 * view.scale - 120) < 1e-8)
  assert.ok(Math.abs(view.y + 30 * view.scale - 50) < 1e-8)
  const zoomed = { ...view }
  pointer('pointerdown', 1, 120, 50)
  assert.equal(wheel(100), false)
  assert.deepEqual(view, zoomed)
  pointer('pointerup', 1, 120, 50)
  wheel(100)
  assert.ok(Math.abs(view.scale - 2) < 1e-8)
})

test('Mysz przesuwa kartę od 5 px, uwzględnia skalę i blokuje tylko kliknięcie po przeciąganiu', t => {
  const { stage, label, node, saved, active, click, clicks, pointer } = board(t)
  pointer('pointerdown', 1, 50, 40, label)
  pointer('pointermove', 1, 53, 43)
  pointer('pointerup', 1, 53, 43)
  assert.deepEqual(node, { x: 15, y: 25 })
  assert.deepEqual(saved, [])
  assert.equal(click(1), true)

  pointer('pointerdown', 1, 50, 40, label)
  pointer('pointermove', 1, 53, 44)
  assert.deepEqual(node, { x: 16.5, y: 27 })
  assert.ok(stage.classList.contains('dragging'))
  pointer('pointerleave', 1, 53, 44)
  assert.ok(active())
  pointer('pointermove', 1, 80, 20)
  pointer('pointerup', 1, 80, 20)
  pointer('lostpointercapture', 1, 80, 20)
  assert.deepEqual(saved, [{ x: 30, y: 15 }])
  assert.ok(!stage.classList.contains('dragging'))
  assert.equal(active(), false)
  assert.equal(click(0), true)
  assert.equal(click(1), false)
  assert.equal(click(1), true)
  assert.deepEqual(clicks, [1, 0, 1])
})

test('Przesuwanie tła działa w pikselach ekranu i kończy się po utracie przechwycenia', t => {
  const { stage, view, active, pointer, saved } = board(t)
  pointer('pointerdown', 1, 80, 40, stage, 2)
  assert.equal(active(), false)
  pointer('pointerdown', 1, 80, 40)
  pointer('pointermove', 1, 60, 55)
  pointer('lostpointercapture', 1, 60, 55)
  pointer('pointermove', 1, 10, 10)
  assert.equal(active(), false)
  assert.deepEqual(view, { x: 0, y: 5, scale: 2 })
  assert.deepEqual(saved, [])
})

test('Powiększenie dwoma palcami nie otwiera karty i ignoruje trzeci dotyk', t => {
  const { label, view, saved, active, click, pointer } = board(t, 'touch')
  pointer('pointerdown', 2, 90, 50, label)
  pointer('pointerdown', 3, 150, 50)
  pointer('pointerdown', 4, 120, 60)
  pointer('pointermove', 3, 162, 50)
  assert.deepEqual(view, { x: 6, y: -22, scale: 2.4 })
  pointer('pointerup', 2, 90, 50)
  pointer('pointerup', 3, 162, 50)
  assert.equal(active(), false)
  assert.deepEqual(saved, [])
  assert.equal(click(1), false)
})

test('Drugi palec kończy ruch karty, a po zmianie skali jeden palec dalej przesuwa widok', t => {
  const { label, view, saved, active, click, pointer } = board(t, 'touch')
  pointer('pointerdown', 2, 60, 40, label)
  pointer('pointermove', 2, 70, 50)
  pointer('pointerdown', 3, 170, 50)
  assert.deepEqual(saved, [{ x: 20, y: 30 }])
  // Odstęp maleje ze 100 do 50 px, a środek przesuwa się z (120, 50) do (85, 70).
  pointer('pointermove', 3, 100, 90)
  assert.deepEqual(view, { x: 35, y: 40, scale: 1 })
  pointer('pointerup', 3, 100, 90)
  assert.ok(active())
  pointer('pointermove', 2, 90, 80)
  assert.deepEqual(view, { x: 55, y: 70, scale: 1 })
  pointer('pointercancel', 2, 90, 80)
  assert.equal(active(), false)
  assert.equal(saved.length, 1)
  assert.equal(click(1), false)
})
