export const WIDTH = 224
export const HEIGHT = 126
export const STEP_X = WIDTH + 136
export const STEP_Y = HEIGHT + 70
const limit = 100000

// Obie orientacje korzystają z tej samej krzywej. W układzie pionowym
// zamieniamy miejscami osie przed obliczeniami i przy zapisie punktów SVG.
export function connector(a, b) {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y)
  const spaceX = dx - WIDTH, spaceY = dy - HEIGHT
  const outside = Math.max(spaceX, spaceY) < 24
  const vertical = outside ? dy > dx : spaceY > spaceX
  const [u, v, w, h] = vertical ? ['y', 'x', HEIGHT, WIDTH] : ['x', 'y', WIDTH, HEIGHT]
  const point = (p, q) => vertical ? q + ' ' + p : p + ' ' + q
  const result = (path, p, q) => vertical ? { path, x: q, y: p } : { path, x: p, y: q }
  const sign = b[u] >= a[u] ? 1 : -1

  if (!outside) {
    const start = a[u] + (sign > 0 ? w : 0), end = b[u] + (sign > 0 ? 0 : w)
    const mid = (start + end) / 2
    const from = a[v] + h / 2, to = b[v] + h / 2
    return result(`M ${point(start, from)} C ${point(mid, from)} ${point(mid, to)} ${point(end, to)}`,
      mid, (from + to) / 2)
  }

  // Przy nakładaniu wybieramy odsłonięte fragmenty krawędzi. Wyprowadzamy
  // linię poza obie karty, zanim skręci w kierunku drugiej.
  const inset = a[v] === b[v] ? w / 4 : Math.min(w / 4, Math.abs(b[u] - a[u]) / 2)
  const start = a[u] + (sign > 0 ? inset : w - inset)
  const end = b[u] + (sign > 0 ? w - inset : inset)
  const top = Math.min(a[v], b[v])
  const rise = 72
  let path = `M ${point(start, a[v])}`
  if (a[v] !== top) path += ` L ${point(start, top)}`
  path += ` C ${point(start, top - rise)} ${point(end, top - rise)} ${point(end, top)}`
  if (b[v] !== top) path += ` L ${point(end, b[v])}`
  return result(path, (start + end) / 2, top - rise * 3 / 4)
}

// Przesunięcie w pikselach ekranu, przed skalowaniem współrzędnych tablicy.
export function fitView(nodes, width, height) {
  if (!nodes.length) return { x: width / 2, y: height / 2, scale: 1 }
  const xs = nodes.map(n => n.x), ys = nodes.map(n => n.y)
  const left = Math.min(...xs), right = Math.max(...xs) + WIDTH
  const top = Math.min(...ys), bottom = Math.max(...ys) + HEIGHT
  const scale = Math.max(0.1, Math.min(1, width / (right - left + 56), height / (bottom - top + 56)))
  return { x: (width - (left + right) * scale) / 2, y: (height - (top + bottom) * scale) / 2, scale }
}

// Sprawdzamy środek, a potem kolejne pola spirali wokół niego.
export function freeSpot(nodes, cx, cy) {
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) throw new TypeError('Nieprawidłowy środek widoku')
  const clamp = n => Math.max(-limit, Math.min(limit, Math.round(n)))
  let x = clamp(cx - WIDTH / 2), y = clamp(cy - HEIGHT / 2)
  const free = () => Math.abs(x) <= limit && Math.abs(y) <= limit &&
    nodes.every(n => Math.abs(x - n.x) >= STEP_X || Math.abs(y - n.y) >= STEP_Y)
  if (free()) return { x, y }
  const steps = [[STEP_X, 0], [0, STEP_Y], [-STEP_X, 0], [0, -STEP_Y]]
  for (let side = 0; ; side++) {
    const [dx, dy] = steps[side % 4]
    const length = Math.floor(side / 2) + 1
    for (let i = 0; i < length; i++) {
      x += dx
      y += dy
      if (free()) return { x, y }
    }
  }
}
