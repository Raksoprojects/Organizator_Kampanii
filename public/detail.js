import { categories, dialog, excerpt, clean } from './common.js'
import { fold } from './links.js'
import { openPlaces } from './places.js'
import { assignCollections } from './collection-links.js'
import { evidence, evidenceLabel, sessionLinks } from './evidence.js'
import { approximate, chapterName, chapterOf, confirmed, isOpen, timelineGroup } from './dates.js'
import { parseDates } from './calendar-ki.js'
import { transferEvents } from './transfer.js'
import { attachCards, isMaterial } from './screen-plan.js'
import { attachBoard } from './board-attach.js'
import { relationActions, showRelationsOnCard } from './relation-card.js'

// Dane prezentujemy wyłącznie z aktywnego indeksu MG, bez wykonywania kodu notatki.
const folders = new Map([
  ['01 Kampania/Wątki', 'wątek'], ['02 Sesje', 'sesja'], ['03 Drużyna', 'bg'],
  ['04 BN', 'bn'], ['05 Stworzenia', 'stworzenie'], ['06 Lokacje', 'lokacja'],
  ['07 Frakcje', 'frakcja'], ['08 Przedmioty', 'przedmiot'], ['09 Wydarzenia', 'wydarzenie'],
  ['10 Sekrety', 'sekret']
])
const collator = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' })
const kindName = kind => ['bn', 'bg'].includes(kind) ? kind.toUpperCase() : kind
const status = e => e.status?.trim() || (e.kind === 'wydarzenie' ? 'Propozycja' : '')
const photos = e => (e.images || []).filter(p => /^[a-f0-9]{64}\.(?:png|jpg|webp|gif)$/.test(p?.file))
const imageUrl = p => '/api/image?file=' + p.file

function photoButton(p, i, esc, style = '') {
  const alt = p.caption || 'Ilustracja ' + (i + 1)
  return `<button class="ed-photo ${style}" data-photo="${i}" aria-label="Powiększ · ${esc(alt)}">
    <img src="${imageUrl(p)}" alt="${esc(alt)}" ${i ? 'loading="lazy"' : ''}>
    ${p.caption ? `<span>${esc(p.caption)}</span>` : ''}
  </button>`
}

function openGallery(images, i, { icon, esc }) {
  const d = dialog('Ilustracje · tylko MG', `<div class="ed-zoom"><img alt="">
    <div class="row"><button aria-label="Poprzednia">${icon('arrow-left')}</button>
    <span aria-live="polite"></span><button aria-label="Następna">${icon('arrow-right')}</button></div></div>`)
  d.classList.add('ed-lightbox')
  const img = d.querySelector('img')
  function show(step) {
    i = (i + step + images.length) % images.length
    const p = images[i]
    img.src = imageUrl(p)
    img.alt = p.caption || 'Ilustracja ' + (i + 1)
    d.querySelector('.ed-zoom span').textContent = [`${i + 1} / ${images.length}`, p.caption].filter(Boolean).join(' · ')
  }
  d.querySelectorAll('.ed-zoom button').forEach((b, n) => {
    b.hidden = images.length < 2
    b.onclick = () => show(n ? 1 : -1)
  })
  d.onkeydown = ev => {
    if (ev.key === 'ArrowLeft') show(-1)
    if (ev.key === 'ArrowRight') show(1)
  }
  show(0)
}

function field(e, name) {
  switch (name) {
    case 'file.name': return e.title
    case 'typ': return e.kind
    case 'status': return status(e)
    case 'nastepny_krok': return e.next
    case 'data_swiata': return e.date
    case 'data_realna': return e.realDate ?? e.meta?.data_realna
    case 'nr': return e.order || e.meta?.nr
    default: return Object.hasOwn(e.meta ?? {}, name) ? e.meta[name] : null
  }
}

function printable(value) {
  if (Array.isArray(value)) return value.map(printable).filter(Boolean).join(', ')
  if (value && typeof value === 'object') return JSON.stringify(value)
  if (typeof value === 'boolean') return value ? 'tak' : 'nie'
  return String(value ?? '')
}

// Rozpoznajemy zamknięty podzbiór zapytań z szablonów. Inne zostają jako źródło.
function condition(text, entry, index) {
  const contains = text.match(/^contains\((file\.outlinks|lokacja|miejsce|frakcja|czesc_z),\s*this\.file\.link\)$/i)
  if (contains) {
    if (contains[1] === 'file.outlinks') return e => index.links.get(e.id)?.has(entry.id)
    return e => [field(e, contains[1])].flat().some(value => {
      if (typeof value !== 'string') return false
      const links = [...value.matchAll(/\[\[([^\]]+)\]\]/g)]
      return links.length ? links.some(m => index.resolve(m[1], e.id)?.id === entry.id)
        : index.resolve(value, e.id)?.id === entry.id
    })
  }
  const match = text.match(/^(!?)(\w+)(?:\s*(!=|=|>=|<=)\s*("[^"]*"|-?\d+|false|true))?$/)
  if (!match) return null
  const [, neg, key, op, literal] = match
  if (!op) return e => {
    const raw = field(e, key)
    return Boolean(Array.isArray(raw) ? raw.length : raw) !== Boolean(neg)
  }
  if (neg) return null
  const target = literal.replace(/^"|"$/g, '')
  if (op === '>=') return e => Number(field(e, key)) >= Number(target)
  if (op === '<=') return e => Number(field(e, key)) <= Number(target)
  return e => {
    const same = String(field(e, key) ?? (target === '0' ? 0 : '')) === target
    return op === '=' ? same : !same
  }
}

function query(source, entry, ctx) {
  const lines = source.trim().split(/\r?\n/).map(s => s.trim())
  const header = lines.shift()
  if (header !== 'LIST' && !header.startsWith('TABLE WITHOUT ID ')) return
  const columns = (header === 'LIST' ? ['file.link AS "Wpis"'] : header.slice(17).split(/,\s*/))
    .map(s => s.match(/^([\w.]+) AS "([^"]+)"$/))
  const from = lines.shift()
  if (columns.some(c => !c) || !from?.match(/^FROM "[^"]*"(?: OR "[^"]+")*$/)) return
  const kinds = [...from.matchAll(/"([^"]+)"/g)].map(m => folders.get(m[1]))
  if (kinds.includes(undefined)) return
  let rows = ctx.entries.filter(e => !e.deleted && (!kinds.length || kinds.includes(e.kind)))
  for (const line of lines) {
    if (line.startsWith('WHERE ')) {
      const groups = line.slice(6).split(' OR ').map(group =>
        group.split(' AND ').map(test => condition(test, entry, ctx.index)))
      if (groups.flat().includes(null)) return
      rows = rows.filter(e => groups.some(group => group.every(test => test(e))))
    } else if (line.startsWith('SORT ')) {
      const keys = line.slice(5).split(/,\s*/).map(s => s.match(/^([\w.]+) (ASC|DESC)$/))
      if (keys.some(k => !k)) return
      rows.sort((a, b) => {
        for (const [, key, direction] of keys) {
          const x = field(a, key), y = field(b, key)
          const d = typeof x === 'number' && typeof y === 'number' ? x - y
            : collator.compare(printable(x), printable(y))
          if (d) return direction === 'ASC' ? d : -d
        }
        return collator.compare(a.title, b.title)
      })
    } else if (/^LIMIT \d+$/.test(line)) rows = rows.slice(0, Number(line.slice(6)))
    else return
  }
  return { rows, columns }
}

export function makeReader(entry, ctx) {
  const { esc, index } = ctx
  const images = photos(entry)
  const md = window.markdownit({ html: false, linkify: false })
  function wiki(raw, from) {
    const [target, alias] = raw.replace(/\\\|/g, '|').split('|')
    const found = index.resolve(target, from)
    const [name, anchor] = target.split('#')
    const text = esc(alias || name.trim().split('/').pop() || anchor || raw)
    if (!found) return `<button class="ed-wiki ed-unresolved" data-missing="${esc(name.trim())}"
      title="Nie rozpoznano odnośnika. Dodaj wpis">${text}</button>`
    return `<button class="ed-wiki" data-entry="${esc(found.id)}" data-anchor="${esc(anchor ?? '')}">${text}</button>`
  }
  md.inline.ruler.before('link', 'wikilink', (state, silent) => {
    if (state.linkLevel || !['[', '!'].includes(state.src[state.pos])) return false
    const match = state.src.slice(state.pos, state.posMax).match(/^!?\[\[([^\[\]\n]+)\]\]/)
    if (!match) return false
    if (!silent) state.push('wikilink', '', 0).content = match[1]
    state.pos += match[0].length
    return true
  })
  const rules = md.renderer.rules
  rules.wikilink = (tokens, i, opts, env) => wiki(tokens[i].content, env.from ?? entry.id)
  rules.image = (tokens, i) => {
    const src = tokens[i].attrGet('src')
    const n = images.findIndex(p => imageUrl(p) === src)
    if (n < 0) return esc(tokens[i].content || 'Obraz niedostępny')
    return photoButton({ ...images[n], caption: tokens[i].content || images[n].caption }, n, esc, 'ed-inline-photo')
  }
  rules.link_open = (tokens, i) => {
    const href = tokens[i].attrGet('href') || ''
    if (/^https?:\/\//i.test(href)) return `<a href="${esc(href)}" rel="noopener noreferrer" target="_blank">`
    const decoded = md.utils.lib.mdurl.decode(href)
    const card = index.resolve(decoded, entry.id)
    return card ? `<a href="#" data-entry="${esc(card.id)}" data-anchor="${esc(decoded.split('#')[1] ?? '')}">` : '<a>'
  }
  rules.table_open = () => '<div class="ed-scroll"><table>'
  rules.table_close = () => '</table></div>'
  const value = (v, from) => {
    const text = printable(v)
    return text.includes('[[') ? md.renderInline(text, { from }) : esc(text || '—')
  }
  const fence = rules.fence
  rules.fence = (tokens, i, ...args) => {
    const { info, content } = tokens[i]
    const lang = info.trim().toLowerCase()
    if (!['dataview', 'dataviewjs', 'mermaid'].includes(lang)) return fence(tokens, i, ...args)
    const start = `<details class="ed-code"><summary>Źródło · ${esc(info)}</summary><pre>${esc(content)}</pre></details>`
    const result = lang === 'dataview' && query(content, entry, ctx)
    if (!result) return start
    const { rows, columns } = result
    if (!rows.length) return '<p class="muted">Brak pasujących wpisów.</p>' + start
    const th = columns.map(c => `<th>${esc(c[2])}</th>`).join('')
    const tr = rows.map(e => '<tr>' + columns.map(([, key]) => '<td>' + (key === 'file.link'
      ? `<button class="ed-wiki" data-entry="${esc(e.id)}">${esc(e.title)}</button>`
      : value(field(e, key), e.id)) + '</td>').join('') + '</tr>').join('')
    return `<div class="ed-scroll"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>` + start
  }

  md.core.ruler.before('inline', 'obsidian-callouts', ({ tokens }) => {
    const stack = []
    tokens.forEach((token, i) => {
      if (token.type === 'blockquote_open') {
        const first = tokens[i + 2]
        const match = first?.type === 'inline' && first.content.match(/^\[!(\w+)\][+-]?[ \t]*(.*)(?:\n|$)/)
        if (match) {
          token.meta = { kind: match[1].toLowerCase(), title: match[2] }
          first.content = first.content.slice(match[0].length)
        }
        stack.push(token.meta)
      } else if (token.type === 'blockquote_close') token.meta = stack.pop()
    })
  })
  rules.blockquote_open = (tokens, i) => {
    const meta = tokens[i].meta
    if (!meta) return '<blockquote>'
    const title = meta.title ? `<strong>${md.renderInline(meta.title)}</strong>` : ''
    if (meta.kind === 'sekret' || meta.kind === 'secret') return '<details class="ed-secret"><summary>Sekret MG</summary>' + title
    return `<blockquote class="ed-callout ed-${esc(meta.kind)}">${title}`
  }
  rules.blockquote_close = (tokens, i) => ['sekret', 'secret'].includes(tokens[i].meta?.kind) ? '</details>' : '</blockquote>'
  return {
    render: text => md.render(text), value,
    cover: () => images.length ? photoButton(images[0], 0, esc, 'ed-cover') : '',
    zoom: i => images[i] && openGallery(images, i, ctx)
  }
}

export function foldSecrets(body) {
  // Część notatek używa nagłówka zamiast bloku [!sekret].
  for (const h of body.querySelectorAll(':scope > :is(h1,h2,h3,h4,h5,h6)')) {
    if (!/^(?:🔒\s*|sekret(?:y|ów)?\b|(?:tylko |materiał(?:y)? )?dla MG\b|materiał(?:y)? MG\b|tylko MG\b)/i.test(h.textContent.trim())) continue
    const box = document.createElement('details')
    box.className = 'ed-secret'
    box.innerHTML = '<summary>Sekret MG</summary>'
    h.before(box)
    box.append(h)
    while (box.nextSibling) {
      const next = box.nextSibling
      if (/^H[1-6]$/.test(next.nodeName) && next.nodeName <= h.nodeName) break
      box.append(next)
    }
  }
}

function prepareSections(sheet, signal) {
  foldSecrets(sheet.querySelector('.ed-prose'))
  const headings = [...sheet.querySelectorAll('.ed-reader :is(h1,h2,h3)')]
    .filter(h => !h.closest('details, blockquote, table') && h.textContent.trim())
  if (!headings.length) return
  const toc = sheet.querySelector('.ed-toc')
  const list = toc.querySelector('.ed-list')
  const label = sheet.querySelector('.ed-mobile span')
  toc.hidden = false
  let active
  function select(button) {
    if (active === button) return
    active?.removeAttribute('aria-current')
    active = button
    active.setAttribute('aria-current', 'location')
    label.textContent = button.textContent
    const top = button.offsetTop - list.scrollTop
    if (top < 0 || top + button.offsetHeight > list.clientHeight) list.scrollTop += top - list.clientHeight / 3
  }
  const buttons = headings.map(h => {
    const link = document.createElement('button')
    link.textContent = h.textContent.trim()
    if (h.tagName === 'H3') link.className = 'ed-sub'
    link.onclick = () => {
      sheet.querySelector('.ed-mobile').setAttribute('aria-expanded', 'false')
      select(link)
      h.scrollIntoView?.({ block: 'start' })
    }
    list.append(link)
    return link
  })
  // Długie indeksy mogą mieć setki nagłówków. Szukamy ostatniego nad górną krawędzią.
  function sync() {
    let a = 0, b = headings.length
    while (a + 1 < b) {
      const i = (a + b) >> 1
      if (headings[i].getBoundingClientRect().top <= 96) a = i
      else b = i
    }
    select(buttons[a])
  }
  window.addEventListener('scroll', sync, { passive: true, signal })
  window.addEventListener('resize', sync, { signal })
  sheet.addEventListener('toggle', sync, { capture: true, signal })
  sheet.addEventListener('load', sync, { capture: true, signal })
  select(buttons[0])
}

function dateLabel(e) {
  return [clean(e.date), e.kind === 'wydarzenie' && approximate(e) && 'Data przybliżona'].filter(Boolean).join(' · ')
}

function eventBadges(e, { esc, icon }) {
  if (e.kind !== 'wydarzenie') return ''
  const chapter = chapterOf(e)
  const labels = [
    e.important && `<span class="ed-major">${icon('star')}Wydarzenie przełomowe</span>`,
    e.era && `<span>Epoka · ${esc(e.era)}</span>`,
    e.lane && `<span>Tor · ${esc(e.lane)}</span>`,
    chapter && `<span>${esc(chapterName(chapter))}</span>`
  ].filter(Boolean)
  return labels.length ? `<div class="ed-badges ed-timeline">${labels.join('')}</div>` : ''
}

function atlasLinks(e, related, { esc, icon, atlas }, section) {
  if (!atlas || e.deleted) return ''
  const rows = []
  let restricted = e.meta?.tylko_mg === true, regions = 0, routes = 0
  for (const map of related) {
    if (map.kind !== 'mapa') continue
    // Atlas pokazuje po jednej planszy na plik, nawet jeśli w galerii jest kilka kopii.
    const boards = photos(map).filter((p, i, all) => all.findIndex(b => b.file === p.file) === i)
    function add(feature, type, id) {
      if (feature.target !== e.id && feature.mapTarget !== e.id) return
      const board = boards.findIndex(p => p.file === feature.file)
      if (board < 0) return
      let label = '', glyph = 'map-pin'
      if (type === 'region') {
        regions++
        label = 'Obszar'
        glyph = 'pentagon'
      } else if (type === 'route') {
        routes++
        label = feature.stage === 'travelled' ? 'Przebyta trasa' : feature.stage === 'planned' ? 'Planowana trasa' : 'Trasa'
        glyph = 'route'
      }
      if (map.meta?.tylko_mg === true || feature.symbol === 'secret') restricted = true
      const where = [label, map.title, boards.length > 1 && (boards[board].caption || 'Plansza ' + (board + 1)), feature.layer]
        .filter(Boolean).join(' · ')
      rows.push(`<button data-atlas-map="${esc(map.id)}" data-${type}="${esc(id)}">
        ${icon(glyph)}<span>${esc(feature.label || e.title)}<small>${esc(where)}</small></span>${icon('arrow-up-right')}</button>`)
    }
    map.markers?.forEach((pin, i) => add(pin, 'marker', i))
    map.mapRoutes?.forEach(route => {
      if (route.id) add(route, route.kind === 'region' ? 'region' : 'route', route.id)
    })
  }
  const title = routes ? (routes === rows.length ? 'Trasy na mapach' : 'Oznaczenia na mapach') :
    !regions ? 'Pinezki na mapach' : regions === rows.length ? 'Obszary na mapach' : 'Pinezki i obszary'
  return rows.length ? section(title + ' · ' + rows.length,
    `<div class="ed-list ed-map-links">${rows.join('')}</div>`, !restricted && rows.length <= 3) : ''
}

function sidebar(e, ctx, reader) {
  const { esc, index, icon } = ctx
  const section = (name, body, open = false) => `<details class="panel ed-section" ${open && e.kind !== 'sekret' ? 'open' : ''}>
    <summary>${name}</summary>${body}</details>`
  const incoming = index.backlinks.get(e.id), outgoing = index.links.get(e.id)
  const related = [...new Set([...outgoing, ...incoming])].map(id => index.byId.get(id)).filter(c => c && !c.deleted)
  const events = related.filter(c => c.kind === 'wydarzenie').length
  related.sort((a, b) => collator.compare(a.title, b.title))
  const history = e.kind === 'wydarzenie' ? [] : related.filter(c => c.kind === 'wydarzenie' && confirmed(c))
    .sort((a, b) => (a.order || Infinity) - (b.order || Infinity))
  const historySection = history.length ? section('W historii świata · ' + history.length,
    `<div class="ed-list ed-history">${history.map(c => {
      const when = dateLabel(c) || (chapterOf(c) ? chapterName(chapterOf(c)) : 'Bez daty')
      return `<button data-entry="${esc(c.id)}"><small>${esc(when)}</small>${esc(c.title)}</button>`
    }).join('')}</div>`, history.length <= 3) : ''
  const list = related.map(c => {
    const from = incoming.has(c.id), to = outgoing.has(c.id)
    const direction = from && to ? '↔' : from ? '←' : '→'
    const hint = from && to ? 'W obie strony' : from ? 'Link przychodzący' : 'Link wychodzący'
    const info = c.kind === 'wydarzenie' ? status(c) : kindName(c.kind)
    return `<button data-entry="${esc(c.id)}" data-in="${from}" data-out="${to}" data-kind="${esc(c.kind)}">
      <span><i title="${hint}">${direction}</i> ${esc(c.title)}</span><small>${esc(info)}</small></button>`
  }).join('')
  const relations = `<div class="ed-filters">
    <select aria-label="Rodzaj powiązań">
      <option value="all">Wszystkie · ${related.length}</option>
      <option value="events">Wydarzenia · ${events}</option>
      <option value="in">Linki przychodzące · ${incoming.size}</option>
      <option value="out">Linki wychodzące · ${outgoing.size}</option>
    </select>
    ${related.length > 8 ? '<input type="search" aria-label="Filtruj powiązania" placeholder="Szukaj w powiązaniach…">' : ''}
    </div><div class="ed-list ed-links">${list}</div>
    <p class="muted" ${list ? 'hidden' : ''}>Brak powiązań.</p>`
  const missing = index.missing.get(e.id) ?? []
  const refs = e.kind === 'bn' ? evidence(ctx.entries,index).sources(e.id) : null
  const mentions = !refs ? '' : section('Wzmianki w sesjach',
    `<p class="muted">${evidenceLabel(refs)}. Sam link nie potwierdza spotkania.</p>
    <div class="mg-sessions">${sessionLinks(refs.seen,esc)}</div>
    ${refs.other.length ? `<p class="muted">Inne odnośniki</p><div class="mg-sessions">${sessionLinks(refs.other,esc)}</div>` : ''}`,true)
  const fields = Object.entries(e.meta ?? {}).filter(([key, v]) =>
    !['tags', 'tagi', 'aliases', 'typ', 'data_realna', 'data_swiata', 'status', 'nastepny_krok'].includes(key)
    && !(key === 'nr' && Number(v) === e.order) && printable(v))
  const data = [['Aliasy', e.aliases], ['Plik', e.path], ...fields]
    .filter(([, v]) => printable(v)).map(([k, v]) =>
      `<dt>${esc(k.replaceAll('_', ' '))}</dt><dd>${reader.value(v, e.id)}</dd>`).join('')
  const raw = e.rawMeta ? `<details class="ed-code"><summary>Oryginalny nagłówek YAML</summary><pre>${esc(e.rawMeta)}</pre></details>` : ''
  const html = `<aside class="ed-side" aria-label="Nawigacja po karcie">
    <button class="ed-mobile" aria-expanded="false" aria-label="Sekcje i powiązania">${icon('list')}<span>Sekcje i powiązania</span>${icon('chevrons-up-down')}</button>
    <div class="stack ed-nav">
      <details class="panel ed-section ed-toc" open hidden><summary>Na tej karcie</summary><div class="ed-list"></div></details>
      ${atlasLinks(e, related, ctx, section)}
      ${mentions}
      ${historySection}
      ${section('Powiązania · ' + related.length, relations, related.length > 0)}
      ${data || raw ? section('Metadane', `<dl>${data}</dl>` + raw) : ''}
      ${missing.length ? section('Nierozpoznane · ' + missing.length,
        '<p class="muted">Sprawdź nazwę lub utwórz nowy wpis.</p><div class="ed-list">' +
        missing.map(name => `<button data-missing="${esc(name)}">${esc(name)}<small>Dodaj</small></button>`).join('') + '</div>') : ''}
    </div>
  </aside>`
  return { html, events }
}

function connectSidebar(sheet) {
  const menu = sheet.querySelector('.ed-mobile')
  const list = sheet.querySelector('.ed-links')
  const select = sheet.querySelector('.ed-filters select')
  const search = sheet.querySelector('.ed-filters input')
  menu.onclick = () => menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'))
  function filter() {
    const words = fold(search?.value).trim().split(/\s+/)
    let count = 0
    for (const node of list.children) {
      const text = fold(node.textContent + ' ' + node.dataset.kind)
      const group = select.value
      const matches = group === 'all' || (group === 'events' ? node.dataset.kind === 'wydarzenie' : node.dataset[group] === 'true')
      node.hidden = !matches || !words.every(w => text.includes(w))
      if (!node.hidden) count++
    }
    list.nextElementSibling.hidden = count > 0
    list.scrollTop = 0
  }
  select.onchange = filter
  if (search) search.oninput = filter
  const events = sheet.querySelector('[data-action="events"]')
  if (events) events.onclick = () => {
    menu.setAttribute('aria-expanded', 'true')
    list.closest('details').open = true
    if (search) search.value = ''
    select.value = 'events'
    filter()
    select.focus()
    list.scrollIntoView?.({ block: 'nearest' })
  }
}

function previews(sheet, e, ctx, signal) {
  const panel = sheet.querySelector('.ed-preview')
  const { index, esc } = ctx
  let current, timer, touch
  function hide() {
    clearTimeout(timer)
    panel.hidden = true
    current?.removeAttribute('aria-expanded')
    current = null
  }
  function show(button) {
    const card = index.byId.get(button.dataset.entry)
    if (!card || card.id === e.id || card.deleted) return
    clearTimeout(timer)
    if (current === button) return
    hide()
    current = button
    current.setAttribute('aria-expanded', 'true')
    const p = card.kind !== 'sekret' && photos(card)[0]
    const info = [categories[card.kind]?.[2], status(card), card.date].filter(Boolean).join(' · ')
    const text = excerpt(card)
    panel.innerHTML = `<button class="ed-preview-open" data-open="${esc(card.id)}">
      ${p ? `<img src="${imageUrl(p)}" alt="${esc(p.caption || '')}">` : ''}
      <small>${esc(info)}</small><strong>${esc(card.title)}</strong>
      ${text ? `<span>${esc(text)}</span>` : ''}
      <b>Otwórz kartę ↗</b></button>
      <button class="ed-preview-close" aria-label="Zamknij podgląd">×</button>`
    panel.hidden = false
    const rect = button.getBoundingClientRect()
    const { innerHeight: height, innerWidth: width } = window
    const x = Math.min(width - panel.offsetWidth - 10, Math.max(10, rect.left))
    const y = rect.bottom + panel.offsetHeight + 16 <= height ? rect.bottom + 5 : Math.max(8, rect.top - panel.offsetHeight - 5)
    panel.style.setProperty('--ed-x', x + 'px')
    panel.style.setProperty('--ed-y', y + 'px')
  }
  const link = ev => ev.target.closest('[data-entry]')
  const leave = ev => {
    if (panel.contains(ev.relatedTarget) || current?.contains(ev.relatedTarget)) return
    clearTimeout(timer)
    timer = setTimeout(hide, 220)
  }
  sheet.addEventListener('pointerover', ev => {
    if (ev.pointerType === 'touch') return
    if (panel.contains(ev.target)) clearTimeout(timer)
    else if (link(ev)) show(link(ev))
  })
  sheet.addEventListener('pointerout', ev => {
    if (ev.pointerType !== 'touch' && (link(ev) || panel.contains(ev.target))) leave(ev)
  })
  sheet.addEventListener('focusin', ev => {
    if (panel.contains(ev.target)) clearTimeout(timer)
    else if (link(ev) && !touch) show(link(ev))
  })
  sheet.addEventListener('focusout', ev => { if (!touch) leave(ev) })
  document.addEventListener('pointerdown', ev => {
    touch = ev.pointerType === 'touch'
    if (!panel.contains(ev.target) && !current?.contains(ev.target)) hide()
  }, { signal })
  document.addEventListener('keydown', ev => {
    touch = false
    if (ev.key === 'Escape') hide()
  }, { signal })
  window.addEventListener('scroll', hide, { passive: true, signal })
  panel.onclick = ev => {
    const open = ev.target.closest('[data-open]')
    hide()
    if (open) ctx.go('entry', open.dataset.open)
  }
  return button => {
    if (!touch || current === button || button.dataset.entry === e.id) return false
    show(button)
    return true
  }
}

function articleBody(e, images, ctx, reader) {
  const { esc, icon } = ctx
  let text = e.body?.trim() || ''
  const heading = text.match(/^#[ \t]+([^\n]+)\n?/)
  if (heading && heading[1].trim() === e.title) text = text.slice(heading[0].length).trim()
  // Nie powtarzaj bloków skopiowanych z artykułu do pól karty.
  const used = new Set([e.title, text, ...text.split(/\r?\n\s*\r?\n/)].map(t => t.trim()))
  const section = (content, title, style = '') => {
    const value = content?.trim()
    if (!value || used.has(value)) return ''
    used.add(value)
    return `<section class="${style}">${title ? `<h2>${title}</h2>` : ''}${reader.render(value)}</section>`
  }
  const share = key => e.meta?.tylko_mg === true ? '' : `<button data-share="${key}">${icon('share-2')} Udostępnij tekst</button>`
  const body = [
    section(e.summary, '', 'ed-lead'),
    section(e.next, 'Następny krok', 'ed-next'),
    section(e.appearance, 'Wygląd'),
    `<div class="ed-prose">${text ? reader.render(text) : ''}</div>`,
    section(e.development, 'Rozwój'),
    section(e.notes, 'Konsekwencje', 'ed-next')
  ]
  if (images.length > 1) body.push(`<section><h2>Galeria</h2><div class="ed-gallery">
    ${images.slice(1).map((p, i) => photoButton(p, i + 1, esc)).join('')}</div></section>`)
  if (e.known?.trim()) body.push(`<section class="ed-knowledge">
    <h2>Wiedza graczy</h2><small>Potwierdzona przez MG. Zapis nie wysyła jej graczom.</small>
    ${reader.render(e.known)}${share('known')}</section>`)
  if (e.gm?.trim()) body.push(`<details class="ed-secret"><summary>Notatki · tylko MG</summary>${reader.render(e.gm)}</details>`)
  if (e.reveals?.length) body.push(`<section class="ed-reveals"><h2>Sekrety warunkowe</h2>
    <p class="muted">Odblokowanie umożliwia udostępnienie tekstu. Warunek pozostaje prywatny.</p>
    ${e.reveals.map((r, i) => `<div class="ed-reveal">
      <details class="ed-secret" ${r.unlocked === true ? 'open' : ''}>
        <summary>Sekret ${i + 1} · ${r.unlocked === true ? 'odblokowany' : 'tylko MG'}</summary>
        ${r.condition ? `<div class="ed-condition"><b>Warunek</b>${reader.render(r.condition)}</div>` : ''}
        ${reader.render(r.text)}
      </details>
      <div class="row"><button data-unlock="${i}">
        ${r.unlocked === true ? icon('lock') + ' Zablokuj' : icon('lock-open') + ' Odblokuj'}
      </button>${r.unlocked === true && r.text.trim() ? share(i) : ''}</div>
    </div>`).join('')}</section>`)
  if (!text && !e.asset && !images.length && !body.some(s => s.includes('<section') || s.includes('<details'))) {
    body.push('<p class="muted">Ta karta nie ma jeszcze opisu.</p>')
  }
  return body.join('')
}

export function showEntry(el, e, ctx) {
  const { esc, index, scope, icon } = ctx
  const reader = makeReader(e, ctx)
  const images = photos(e)
  const secret = e.kind === 'sekret'
  const realDate = field(e, 'data_realna')
  const date = dateLabel(e)
  const range = ['sesja', 'wydarzenie'].includes(e.kind) && (confirmed(e)||isOpen(e)) && parseDates(e)
  const button = (action, i, name, style = '') =>
    `<button data-action="${action}" class="${style}">${icon(i)}${name}</button>`
  const side = sidebar(e, ctx, reader)
  const body = articleBody(e, images, ctx, reader)
  const aftermath = [...index.backlinks.get(e.id)].map(id => index.byId.get(id))
    .filter(c => c?.kind === 'konsekwencja' && !c.deleted)
  el.innerHTML = `<article class="ed-sheet stack">
    <header class="ed-heading ${images.length ? 'ed-illustrated' : ''}">
      <div class="ed-title">
        <div class="ed-badges">
          <b>${esc(kindName(e.kind))}${e.kind === 'sesja' && e.order ? ' ' + esc(e.order) : ''}</b>
          <span>${icon('lock-keyhole')} ${e.meta?.tylko_mg === true ? 'Tylko MG · udostępnianie zablokowane' : 'Tylko MG'}</span>
        </div>
        <h1>${esc(e.title)}</h1>
        <div class="ed-badges">
          ${status(e) ? `<span class="ed-status">${esc(status(e))}</span>` : ''}
          ${date ? `<span>${icon('calendar-days')}${esc(date)}</span>` : ''}
          ${realDate ? `<span>Data sesji · ${esc(printable(realDate))}</span>` : ''}
          ${!e.known?.trim() ? '<span>Wiedza graczy niepotwierdzona</span>' : ''}
          ${(e.tags ?? []).map(tag => `<small>#${esc(tag)}</small>`).join('')}
        </div>
        ${eventBadges(e, ctx)}
        ${e.scope === 'world' ? `<p class="ed-scope">${icon('globe')} Wspólny świat · ${scope === 'world'
          ? 'Zmiany zobaczysz w kampaniach korzystających z tej wersji.'
          : 'Edycja utworzy wersję tylko dla tej kampanii.'}</p>` : ''}
        ${e.override ? `<div class="ed-scope">Wersja tej kampanii ${button('revert', 'undo-2', 'Przywróć wersję świata')}</div>` : ''}
      </div>
      ${!secret && images.length ? photoButton(images[0], 0, esc, 'ed-cover') : ''}
    </header>
    <div class="ed-tools">
      ${button('edit', 'pencil', 'Edytuj', 'primary')}
      ${['sesja','wydarzenie'].includes(e.kind)&&timelineGroup(e) ? button('timeline','history','Pokaż na osi') : ''}
      ${range ? button('calendar', 'calendar-days', 'Pokaż w kalendarzu') : ''}
      ${side.events&&e.kind!=='wydarzenie' ? button('linked-timeline','list-tree','Oś powiązanych wydarzeń') : ''}
      ${e.kind==='wydarzenie'&&!confirmed(e) ? button('outcome','book-plus','Zapisz osobny fakt') : ''}
      ${e.kind==='wydarzenie' ? button('transfer','arrow-right-left',confirmed(e)?'Cofnij do propozycji':'Przenieś do historii') : ''}
      ${timelineGroup(e)==='plany' ? button('recap','book-check','Podsumuj sesję') : ''}
      ${timelineGroup(e)==='plany' ? button('screen','panels-top-left','Prowadź sesję') : ''}
      ${scope!=='world'&&timelineGroup(e)!=='plany'&&isMaterial(e) ? button('attach','panels-top-left','Na ekran MG') : ''}
      ${button('board', 'layout-dashboard', 'Na tablicę')}
      ${button('collections', 'folder-tree', 'Kategorie karty')}
      ${e.kind === 'mapa' && images.length ? button('atlas', 'map-pinned', 'Otwórz mapę') : ''}
      ${e.kind === 'lokacja' ? button('places', 'book-open-text', 'Kompendium miejsc') : ''}
      ${button('pin', e.pinned ? 'pin-off' : 'pin', e.pinned ? 'Odepnij' : 'Przypnij')}
      ${button('graph', 'network', 'Powiązania')}
      ${relationActions(e)}
      ${side.events ? button('events', 'calendar-days', 'Wydarzenia · ' + side.events) : ''}
      ${e.meta?.tylko_mg === true ? '' : button('share', 'share-2', 'Udostępnij fragment')}
      ${button('remove', 'trash-2', 'Do kosza', 'danger')}
    </div>
    <div class="ed-grid">
      <div class="panel ed-reader">
        ${e.asset ? `<a class="ed-file" href="/api/file?${esc(new URLSearchParams({ scope, id: e.id }).toString())}" download>
          ${icon('download')} Pobierz plik · ${esc(e.path?.split('/').pop() || e.title)}</a>` : ''}
        ${secret ? `<details class="ed-secret"><summary>Treść sekretu · tylko MG</summary>
          ${images.length ? photoButton(images[0], 0, esc, 'ed-cover') : ''}${body}</details>` : body}
        ${['wątek', 'wydarzenie'].includes(e.kind) ? `<div class="ed-effects">
          ${aftermath.map(c => `<button data-entry="${esc(c.id)}">${icon('footprints')}${esc(c.title)}</button>`).join('')}
          ${button('consequence', 'plus', 'Dodaj konsekwencję')}</div>` : ''}
      </div>
      ${side.html}
    </div>
    <div class="ed-preview" role="group" aria-label="Podgląd wpisu" hidden></div>
  </article>`
  const sheet = el.querySelector('.ed-sheet')
  const controller = new window.AbortController()
  const observer = new window.MutationObserver(() => {
    if (!sheet.isConnected) {
      observer.disconnect()
      controller.abort()
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
  prepareSections(sheet, controller.signal)
  connectSidebar(sheet)
  const relations = showRelationsOnCard(sheet, e, ctx)
  const previewTouch = previews(sheet, e, ctx, controller.signal)
  const selected = () => {
    const selection = window.getSelection()
    const area = sheet.querySelector('.ed-reader')
    return selection && area.contains(selection.anchorNode) && area.contains(selection.focusNode)
      ? selection.toString().trim() : ''
  }
  const share = sheet.querySelector('[data-action="share"]')
  let fragment = ''
  if (share) {
    share.title = 'Możesz najpierw zaznaczyć fragment opisu'
    share.onpointerdown = () => { fragment = selected() }
    share.onpointercancel = () => { fragment = '' }
  }
  sheet.onclick = async event => {
    const item = event.target.closest('button, a[data-entry]')
    if (!item) return
    const { entry: id, anchor, missing, action, photo, share: key, unlock } = item.dataset
    if (item.dataset.relationMode) return ctx.go('relations', item.dataset.relationMode + ':' + e.id)
    if (item.dataset.relationPeer) return ctx.go('entry', item.dataset.relationPeer)
    if (item.dataset.atlasMap) {
      const map = index.byId.get(item.dataset.atlasMap)
      const { region, route, marker } = item.dataset
      // Trasy i obszary współdzielą indeksy. Po zmianie kolejności odszukaj oznaczenie po ID.
      const i = marker !== undefined ? Number(marker) :
        map?.mapRoutes?.findIndex(r => r.id === (region ?? route) && (r.kind === 'region') === (region !== undefined))
      const feature = marker !== undefined ? map?.markers?.[i] : map?.mapRoutes?.[i]
      if (!map || map.deleted || map.kind !== 'mapa' || (feature?.target !== e.id && feature?.mapTarget !== e.id) || !photos(map).some(p => p.file === feature.file))
        return ctx.toast?.('To oznaczenie jest już niedostępne.')
      return marker !== undefined ? ctx.atlas(map, i) : ctx.atlas(map, undefined, i)
    }
    if (photo !== undefined) return openGallery(images, Number(photo), ctx)
    if (key !== undefined) {
      const reveal = e.reveals?.[Number(key)]
      const text = key === 'known' ? e.known : reveal?.unlocked === true ? reveal.text : ''
      if (text?.trim()) return ctx.share(e, text)
      return
    }
    if (unlock !== undefined) {
      item.disabled = true
      try { await ctx.unlock(e, Number(unlock)) }
      catch (err) { ctx.toast(err.message) }
      finally { item.disabled = false }
      return
    }
    if (id) {
      event.preventDefault()
      if (previewTouch(item)) return
      if (id !== e.id) ctx.go('entry', id)
      if (id !== e.id && !anchor) return
      const page = document.querySelector('.ed-sheet')
      const destination = anchor && [...page.querySelectorAll('h1,h2,h3,h4,h5,h6')]
        .find(h => !collator.compare(h.textContent.trim(), anchor.trim()))
      const visible = destination?.closest('details:not([open])') || destination || page
      return visible.scrollIntoView?.()
    }
    if (missing) {
      const title = missing.split('/').pop().replace(/\.md$/i, '')
      return ctx.create('notatka', title === missing ? { title } : { title, aliases: [missing] })
    }
    switch (action) {
      case 'graph': return ctx.go('graph', e.id)
      case 'atlas': return ctx.atlas(e)
      case 'places': return openPlaces(ctx,{location:e})
      case 'collections': return assignCollections(ctx,e)
      case 'edit': return ctx.edit(e)
      case 'timeline': return ctx.go('timeline',e.id)
      case 'calendar': return ctx.go('calendar', String(range.start))
      case 'linked-timeline': return ctx.go('timeline','linked:'+e.id)
      case 'transfer': return transferEvents(ctx,[e])
      case 'outcome': return ctx.create('wydarzenie', {status:'potwierdzone', related:[e.id], fromProposal:e.title,chapter:chapterOf(e),lane:e.lane,era:e.era})
      case 'recap': return ctx.recap(e)
      case 'screen': return ctx.go('screen',e.id)
      case 'attach': return attachCards(ctx,[e])
      case 'board': return attachBoard(ctx, e)
      case 'pin': return ctx.pin(e)
      case 'remove': return ctx.remove(e)
      case 'revert': return ctx.revert(e)
      case 'consequence': return ctx.create('konsekwencja', { related: [e.id] })
      case 'share': {
        const excerpt = selected() || fragment
        fragment = ''
        return ctx.share(e, excerpt)
      }
    }
  }
  return relations
}
