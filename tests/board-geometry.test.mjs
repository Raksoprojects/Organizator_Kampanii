import test from 'node:test'
import assert from 'node:assert/strict'
import { WIDTH, HEIGHT, connector, fitView, freeSpot } from '../public/board-geometry.js'

const epsilon = 1e-7
const close = (x, y) => Math.abs(x - y) < epsilon

// Próbki odcinków i krzywych Béziera z wygenerowanej ścieżki SVG.
function sample(path) {
  const tokens = path.split(/\s+/)
  const read = () => ({ x: Number(tokens.shift()), y: Number(tokens.shift()) })
  assert.equal(tokens.shift(), 'M')
  const points = [read()]
  while (tokens.length) {
    const op = tokens.shift()
    assert.ok(op === 'L' || op === 'C')
    const controls = [points.at(-1), ...(op === 'C' ? [read(), read()] : []), read()]
    for (let i = 1; i <= 32; i++) {
      const t = i / 32
      let level = controls
      while (level.length > 1) {
        level = level.slice(1).map(({ x, y }, j) => ({
          x: (1 - t) * level[j].x + t * x,
          y: (1 - t) * level[j].y + t * y
        }))
      }
      points.push(level[0])
    }
  }
  return points
}

function distanceToEdge(point, card) {
  return Math.max(card.x - point.x, point.x - card.x - WIDTH, card.y - point.y, point.y - card.y - HEIGHT)
}

test('Połączenia biegną od brzegu do brzegu w każdym kierunku, również przy nakładaniu kart', () => {
  const a = Object.freeze({ x: -300, y: 200 })
  for (const dx of [0, 0.125, 62, WIDTH, WIDTH + 23, WIDTH + 24, 710]) {
    for (const dy of [0, 0.25, 82, HEIGHT, HEIGHT + 23, HEIGHT + 24, 610]) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const b = { x: a.x + sx * dx, y: a.y + sy * dy }
        const { path, x, y } = connector(a, b)
        const points = sample(path)
        assert.ok(close(distanceToEdge(points[0], a), 0), path)
        assert.ok(close(distanceToEdge(points.at(-1), b), 0), path)
        assert.ok(points.some(p => close(p.x, x) && close(p.y, y)), path)
        for (const card of [a, b]) {
          assert.ok(points.every(p => distanceToEdge(p, card) >= -epsilon), path)
          assert.ok(distanceToEdge({ x, y }, card) > 0, path)
        }
      }
    }
  }
})

test('Etykieta trafia w środek połączenia, także po zmianie kierunku', () => {
  const a = { x: -850, y: 420 }, b = { x: 100, y: -70 }
  for (const { x, y } of [connector(a, b), connector(b, a)]) {
    assert.equal(x, (a.x + b.x + WIDTH) / 2)
    assert.equal(y, (a.y + b.y + HEIGHT) / 2)
  }
})

test('Dopasowanie widoku centruje wszystkie karty z marginesem na ekranie komputera i telefonu', () => {
  const nodes = [{ x: -200, y: 360 }, { x: 620, y: -170 }]
  for (const [width, height] of [[1440, 540], [360, 800]]) {
    const { x, y, scale } = fitView(nodes, width, height)
    const left = x - 200 * scale, right = x + (620 + WIDTH) * scale
    const top = y - 170 * scale, bottom = y + (360 + HEIGHT) * scale
    assert.ok(close(left, width - right) && close(top, height - bottom))
    assert.ok(left > 0 && top > 0 && scale > 0.1 && scale < 1)
  }
  assert.deepEqual(fitView([], 800, 600), { x: 400, y: 300, scale: 1 })
  assert.equal(fitView([nodes[0]], 800, 600).scale, 1)
  assert.equal(fitView(nodes, 40, 40).scale, 0.1)
})

test('Nowe karty powstają wokół wskazanego środka i zachowują odstępy aż do granicy tablicy', () => {
  assert.deepEqual(freeSpot([], 0, 0), { x: -WIDTH / 2, y: -HEIGHT / 2 })
  for (const [cx, cy] of [[0, 0], [200000, -200000]]) {
    const nodes = []
    for (let i = 0; i < 200; i++) {
      const spot = freeSpot(nodes, cx, cy)
      assert.ok(Math.abs(spot.x) <= 100000 && Math.abs(spot.y) <= 100000)
      assert.ok(nodes.every(n => Math.abs(n.x - spot.x) >= WIDTH + 48 || Math.abs(n.y - spot.y) >= HEIGHT + 48))
      nodes.push(Object.freeze(spot))
    }
  }
  assert.throws(() => freeSpot([], NaN, 0), TypeError)
})
