// Karty mają 176 × 78 px. Między piętrami zostawiamy miejsce na opisy relacji.
const stepX = 176 + 32, stepY = 78 + 86
const compare = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' }).compare

function ellipse(ids, center) {
  if (!center && ids.length === 2) return ids.map((id, i) => ({ id, x: i * 320, y: 0 }))
  const points = ids.map((id, i) => {
    const angle = 2 * Math.PI * i / ids.length
    return { id, x: Math.sin(angle), y: -Math.cos(angle) }
  })
  // Sąsiednie karty muszą zmieścić się obok siebie przynajmniej w jednej osi.
  let radius = center ? 1.5 : 1.3
  for (const [i, p] of points.entries()) {
    const q = points.at(i - 1)
    radius = Math.max(radius, 1 / Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)))
  }
  if (center) points.push({id:center,x:0,y:0})
  return points.map(({ id, x, y }) => ({
    id, x: Math.round((1 + x) * radius * stepX), y: Math.round((1 + y) * radius * 118),
  }))
}

function levels(nodes, family) {
  // Zaczynamy w dowolnym pokoleniu. Przejście przez wspólne dziecko
  // wyrównuje poziomy rodziców również bez relacji partnerskiej.
  if (family) {
    const seen = new Set([nodes[0]])
    for (const node of seen) {
      for (const [group, offset] of [[node.peers, 0], [node.parents, -1], [node.children, 1]]) {
        for (const other of group) {
          if (seen.has(other)) continue
          other.level = node.level + offset
          seen.add(other)
        }
      }
    }
  }
  // Przy kilku drogach do tej samej karty zawsze dajemy pierwszeństwo
  // hierarchii. Np. członek centrali i oddziału trafia pod oddział.
  const ready = nodes.filter(node => !node.parents.length)
  for (const node of nodes) node.pending = node.parents.length
  for (const node of ready) {
    for (const child of node.children) {
      child.level = Math.max(child.level, node.level + 1)
      if (--child.pending === 0) ready.push(child)
    }
  }
  const rows = new Map()
  for (const node of nodes) {
    if (!rows.has(node.level)) rows.set(node.level, [])
    rows.get(node.level).push(node)
  }
  return [...rows.keys()].sort((a, b) => a - b).map(level => rows.get(level))
}

function orderRow(row, center) {
  // Partnerzy pozostają razem przy sortowaniu według położenia ich rodziców.
  const remaining = new Set(row), groups = []
  for (let node of row.sort((a, b) => a.partners.length - b.partners.length)) {
    if (!remaining.has(node)) continue
    const group = []
    while (node) {
      group.push(node)
      remaining.delete(node)
      node = node.partners.find(other => remaining.has(other))
    }
    const parents = group.flatMap(item => item.parents)
    const x = parents.length ? parents.reduce((sum, p) => sum + p.x, 0) / parents.length : center
    groups.push({ group, x, leader: group[0].leader })
  }
  return groups.sort((a, b) => a.x - b.x || b.leader - a.leader).flatMap(item => item.group)
}

export function relationLayout(mode, focusId, edges, byId) {
  const ids = new Set([focusId])
  for (const { from, to } of edges) {
    ids.add(from)
    ids.add(to)
  }
  if (ids.size === 1) return [{ id: focusId, x: 0, y: 0 }]
  const sorted = [...ids].sort((a, b) => compare(byId.get(a).title, byId.get(b).title) || a.localeCompare(b))
  if (mode === 'diplomacy') return ellipse([focusId, ...sorted.filter(id => id !== focusId)])
  if (mode === 'contacts') return sorted.length===2 ? ellipse(sorted) : ellipse(sorted.filter(id=>id!==focusId),focusId)

  const nodes = sorted.map(id => ({ id, parents: [], children: [], peers: [], partners: [], level: 0, leader: false }))
  const index = new Map(nodes.map(node => [node.id, node]))
  for (const { from, to, kind } of edges) {
    const a = index.get(from), b = index.get(to)
    if (kind === 'sibling' || kind === 'partner' || kind === 'kin') {
      a.peers.push(b)
      b.peers.push(a)
      if (kind === 'partner') {
        a.partners.push(b)
        b.partners.push(a)
      }
    } else {
      a.children.push(b)
      b.parents.push(a)
      if (kind === 'leader') b.leader = true
    }
  }
  const rows = levels(nodes, mode === 'family')
  const width = Math.max(...rows.map(row => row.length))
  return rows.flatMap((row, i) => {
    const start = (width - row.length) * stepX / 2
    return orderRow(row, (width - 1) * stepX / 2).map((node, j) => {
      node.x = start + j * stepX
      return { id: node.id, x: node.x, y: i * stepY }
    })
  })
}
