// Kierunek więzi opisuje role na kartach, ale można ją przejść w obie strony.
export function relationPath(edges, startId, endId) {
  if (startId === endId) return []
  const adjacent = new Map()
  for (const edge of edges) {
    for (const id of [edge.from, edge.to]) {
      if (!adjacent.has(id)) adjacent.set(id, [])
      adjacent.get(id).push(edge)
    }
  }

  // Map zachowuje kolejność dodawania, więc służy też jako kolejka BFS.
  const previous = new Map([[startId, null]])
  for (const from of previous.keys()) {
    for (const edge of adjacent.get(from) ?? []) {
      const to = edge.from === from ? edge.to : edge.from
      if (previous.has(to)) continue
      previous.set(to, { edge, from, to })
      if (to === endId) {
        const path = []
        for (let step = previous.get(to); step; step = previous.get(step.from)) path.push(step)
        return path.reverse()
      }
    }
  }
  return null
}
