// Wyszukiwanie pomija diakrytykę. Przy rozpoznawaniu linków Lad ≠ Ład.
export function fold(text) {
  return String(text ?? '').toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '').replaceAll('ł', 'l')
}

function key(text) {
  return text.trim().normalize('NFC').toLowerCase()
}

function targetName(raw) {
  return raw.split(/[|#]/, 1)[0].replace(/\\\s*$/, '').trim()
}

function pathKey(path, directory = '') {
  const parts = directory ? directory.split('/') : []
  for (const part of key(path).replaceAll('\\', '/').replace(/\.md$/, '').split('/')) {
    if (!part || part === '.') continue
    if (part === '..') {
      if (!parts.length) return ''
      parts.pop()
    } else {
      parts.push(part)
    }
  }
  return parts.join('/')
}

function parent(path) {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')))
}

// Zachowaj null dla kolizji, aby kolejność wpisów nie decydowała o wyniku.
function register(map, name, entry) {
  if (!name) return
  if (map.has(name) && map.get(name) !== entry) map.set(name, null)
  else map.set(name, entry)
}

function* strings(value) {
  if (typeof value === 'string') yield value
  else if (value && typeof value === 'object') {
    for (const child of Object.values(value)) yield* strings(child)
  }
}

export function* wikiTargets(text) {
  let fence = ''
  for (const line of text.split(/\r?\n/)) {
    const content = line.replace(/^\s*(?:>\s*)*/, '')
    const marker = content.match(/^(`{3,}|~{3,})/)?.[0]
    if (fence) {
      if (marker?.startsWith(fence) && !content.slice(marker.length).trim()) fence = ''
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    if (/^(?: {4}|\t)/.test(line) && !/^(?:[-*+]|\d+\.)\s/.test(content)) continue
    const prose = line.replace(/(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/g, ' ')
    for (const match of prose.matchAll(/(?<!\\)\[\[([^\[\]]+)\]\]/g)) {
      const target = targetName(match[1])
      if (target) yield target
    }
  }
}

export function createIndex(entries) {
  const byId = new Map()
  const paths = new Map()
  const suffixes = new Map()
  const names = new Map()
  const aliases = new Map()
  const chapters = new Map()
  const links = new Map()
  const backlinks = new Map()
  const missing = new Map()

  for (const entry of entries) {
    byId.set(entry.id, entry)
    links.set(entry.id, new Set())
    backlinks.set(entry.id, new Set())
    const path = pathKey(entry.path ?? '')
    register(paths, path, entry)
    const parts = path.split('/')
    register(names, parts.at(-1), entry)
    register(names, key(entry.title), entry)
    if (entry.kind === 'źródło' && typeof entry.meta?.rozdzial === 'string') {
      const chapter = entry.meta.rozdzial.trim().match(/^(rozdział\s+(?:[ivxlcdm]+|\d+))\s*:/i)
      if (chapter) register(chapters, key(chapter[1]), entry)
    }
    for (let i = 1; i < parts.length - 1; i++) {
      register(suffixes, parts.slice(i).join('/'), entry)
    }
    const labels = Array.isArray(entry.aliases) ? entry.aliases : [entry.aliases]
    for (const alias of labels) {
      if (typeof alias === 'string') register(aliases, key(alias), entry)
    }
  }

  function resolve(target, fromId) {
    const raw = String(target ?? '').trim()
    if (raw.startsWith('#')) return byId.get(fromId) ?? null
    const name = key(targetName(raw)).replaceAll('\\', '/')
    if (!name) return null
    const path = pathKey(name)
    const source = byId.get(fromId)?.path
    if (name.includes('/')) {
      if (name.startsWith('./') || name.startsWith('../')) {
        return source ? paths.get(pathKey(name, parent(pathKey(source)))) ?? null : null
      }
      if (paths.has(path) || name.startsWith('/')) return paths.get(path) ?? null
      if (source) {
        const relative = pathKey(name, parent(pathKey(source)))
        if (paths.has(relative)) return paths.get(relative)
      }
      if (suffixes.has(path)) return suffixes.get(path)
    }
    if (names.has(path)) {
      const entry = names.get(path)
      if (entry || !source) return entry
      return paths.get(pathKey(name, parent(pathKey(source)))) ?? null
    }
    if (aliases.has(name)) return aliases.get(name)
    return chapters.get(name) ?? null
  }

  for (const entry of entries) {
    const { id } = entry
    const unresolved = new Set()
    function connect(to) {
      if (to === id || !byId.has(to)) return
      links.get(id).add(to)
      backlinks.get(to).add(id)
    }
    for (const to of entry.related ?? []) connect(to)
    for (const m of entry.markers ?? []) {
      if (m.target) connect(m.target)
      if (m.mapTarget) connect(m.mapTarget)
    }
    for (const r of entry.mapRoutes ?? []) if (r.kind === 'region' && r.target) connect(r.target)
    for (const text of strings([entry.body, entry.meta, entry.next, entry.notes,entry.summary,entry.appearance,entry.known,entry.development,entry.gm,entry.reveals])) {
      if (!text.includes('[[')) continue
      for (const target of wikiTargets(text)) {
        const found = resolve(target, id)
        if (found) connect(found.id)
        else unresolved.add(target)
      }
    }
    missing.set(id, [...unresolved])
  }
  return { byId, resolve, links, backlinks, missing }
}
