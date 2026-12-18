// Dane prezentujemy wyłącznie z aktywnego indeksu MG, bez wykonywania kodu notatki.
const folders = new Map([
  ['01 Kampania/Wątki', 'wątek'], ['02 Sesje', 'sesja'], ['03 Drużyna', 'bg'],
  ['04 BN', 'bn'], ['05 Stworzenia', 'stworzenie'], ['06 Lokacje', 'lokacja'],
  ['07 Frakcje', 'frakcja'], ['08 Przedmioty', 'przedmiot'], ['09 Wydarzenia', 'wydarzenie'],
  ['10 Sekrety', 'sekret']
])
const collator = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' })
const kindName = kind => ['bn', 'bg'].includes(kind) ? kind.toUpperCase() : kind

function field(e, name) {
  switch (name) {
    case 'file.name': return e.title
    case 'typ': return e.kind
    case 'status': return e.status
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

function makeReader(entry, ctx) {
  const { esc, index } = ctx
  const md = window.markdownit({ html: false, linkify: false })
  function wiki(raw, from) {
    const [target, alias] = raw.replace(/\\\|/g, '|').split('|')
    const found = index.resolve(target, from)
    const [name, anchor] = target.split('#')
    const text = esc(alias || name.trim().split('/').pop() || anchor || raw)
    if (!found) return `<button class="ed-wiki ed-unresolved" data-missing="${esc(name.trim())}"
      title="Nie rozpoznano odnośnika. Dodaj wpis">${text}</button>`
    return `<button class="ed-wiki" data-entry="${esc(found.id)}" data-anchor="${esc(anchor ?? '')}"
      title="${esc(found.title)}">${text}</button>`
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
  rules.image = (tokens, i) => esc(tokens[i].content || 'Obraz zewnętrzny')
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
  return { render: text => md.render(text), value }
}

function prepareSections(sheet) {
  const body = sheet.querySelector('.ed-prose')
  // Niektóre notatki używają zwykłego nagłówka zamiast bloku [!sekret].
  for (const h of body.querySelectorAll(':scope > :is(h1,h2,h3,h4,h5,h6)')) {
    if (!/^(?:🔒\s*|sekret(?:y|ów)?\b|(?:tylko |materiały? )?dla MG\b|tylko MG\b)/i.test(h.textContent.trim())) continue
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
  const headings = [...body.querySelectorAll(':scope > h2')].filter(h => !h.closest('.ed-secret'))
  if (headings.length < 4) return
  const toc = sheet.querySelector('.ed-toc')
  toc.hidden = false
  for (const h of headings) {
    const link = document.createElement('button')
    link.textContent = h.textContent
    link.onclick = () => h.scrollIntoView({ block: 'start' })
    toc.lastElementChild.append(link)
  }
}

function sidebar(e, ctx, reader) {
  const { esc, index } = ctx
  const section = (name, body, open = false) => `<details class="panel ed-section" ${open && e.kind !== 'sekret' ? 'open' : ''}>
    <summary>${name}</summary>${body}</details>`
  function links(title, ids) {
    const cards = [...ids].map(id => index.byId.get(id)).filter(card => card && !card.deleted)
    const list = cards.sort((a, b) => collator.compare(a.title, b.title))
      .map(card => `<button data-entry="${esc(card.id)}"><span>${esc(card.title)}</span><small>${esc(kindName(card.kind))}</small></button>`)
    return section(title + ' · ' + cards.length, `<div class="ed-list">${list.join('')}</div>`, cards.length > 0)
  }
  const missing = index.missing.get(e.id) ?? []
  const fields = Object.entries(e.meta ?? {}).filter(([key, v]) =>
    !['tags', 'tagi', 'aliases', 'typ', 'data_realna', 'data_swiata', 'status', 'nastepny_krok'].includes(key) && printable(v))
  const data = [['Aliasy', e.aliases], ['Plik', e.path], ...fields]
    .filter(([, v]) => printable(v)).map(([k, v]) =>
      `<dt>${esc(k.replaceAll('_', ' '))}</dt><dd>${reader.value(v, e.id)}</dd>`).join('')
  const raw = e.rawMeta ? `<details class="ed-code"><summary>Oryginalny nagłówek YAML</summary><pre>${esc(e.rawMeta)}</pre></details>` : ''
  return `<aside class="stack ed-side">
    <details class="panel ed-section ed-toc" hidden><summary>Na tej karcie</summary><div class="ed-list"></div></details>
    ${data || raw ? section('Metadane', `<dl>${data}</dl>` + raw) : ''}
    ${links('Linki przychodzące', index.backlinks.get(e.id) ?? [])}
    ${links('Linki wychodzące', index.links.get(e.id) ?? [])}
    ${missing.length ? section('Nierozpoznane · ' + missing.length,
      '<p class="muted">Sprawdź nazwę lub utwórz nowy wpis.</p><div class="ed-list">' +
      missing.map(name => `<button data-missing="${esc(name)}">${esc(name)}<small>Dodaj</small></button>`).join('') + '</div>') : ''}
  </aside>`
}

export function showEntry(el, entry, ctx) {
  const e = entry
  const { esc, index, scope, icon } = ctx
  const reader = makeReader(e, ctx)
  const global = e.scope === 'world'
  const secret = e.kind === 'sekret'
  const realDate = field(e, 'data_realna')
  const button = (action, i, name, style = '') =>
    `<button data-action="${action}" class="${style}">${icon(i)}${name}</button>`
  let text = e.body ?? ''
  const heading = text.match(/^\s*#\s+([^\n]+)\n?/)
  if (heading && heading[1].trim() === e.title) text = text.slice(heading[0].length)
  const body = `${e.next ? `<section class="ed-next"><h3>Następny krok</h3>${reader.render(e.next)}</section>` : ''}
    <div class="ed-prose">${text.trim() ? reader.render(text) : e.asset ? '' : '<p class="muted">Ta karta nie ma jeszcze opisu.</p>'}</div>
    ${e.notes ? `<section class="ed-next"><h3>Konsekwencje</h3>${reader.render(e.notes)}</section>` : ''}`
  const aftermath = [...(index.backlinks.get(e.id) ?? [])].map(id => index.byId.get(id))
    .filter(c => c?.kind === 'konsekwencja' && !c.deleted)
  el.innerHTML = `<article class="ed-sheet stack">
    <div class="ed-heading">
      <div class="ed-badges">
        <b>${esc(kindName(e.kind))}${e.kind === 'sesja' && e.order ? ' ' + esc(e.order) : ''}</b>
        ${e.status ? `<span>${esc(e.status)}</span>` : ''}
        ${e.date ? `<span>${icon('calendar-days')}${esc(e.date)}</span>` : ''}
        ${realDate ? `<span>Rozegrano ${esc(printable(realDate))}</span>` : ''}
        ${(e.tags ?? []).map(tag => `<small>#${esc(tag)}</small>`).join('')}
      </div>
      <h1>${esc(e.title)}</h1>
      ${global ? `<p class="ed-scope">${icon('globe')} Wspólny świat · ${scope === 'world'
        ? 'Zmiany zobaczysz w kampaniach korzystających z tej wersji.'
        : 'Edycja utworzy wersję tylko dla tej kampanii.'}</p>` : ''}
      ${e.override ? `<div class="ed-scope">Wersja tej kampanii ${button('revert', 'undo-2', 'Przywróć wersję świata')}</div>` : ''}
    </div>
    <div class="ed-tools">
      ${button('edit', 'pencil', 'Edytuj', 'primary')}
      ${button('pin', e.pinned ? 'pin-off' : 'pin', e.pinned ? 'Odepnij' : 'Przypnij')}
      ${button('graph', 'network', 'Powiązania')}
      ${button('share', 'share-2', 'Udostępnij fragment')}
      ${button('remove', 'trash-2', 'Do kosza', 'danger')}
    </div>
    <div class="ed-grid">
      <div class="panel ed-reader">
        ${e.asset ? `<a class="ed-file" href="/api/file?${esc(new URLSearchParams({ scope, id: e.id }).toString())}" download>
          ${icon('download')} Pobierz plik · ${esc(e.path?.split('/').pop() || e.title)}</a>` : ''}
        ${secret ? `<details class="ed-secret"><summary>Treść sekretu · tylko MG</summary>${body}</details>` : body}
        ${['wątek', 'wydarzenie'].includes(e.kind) ? `<div class="ed-effects">
          ${aftermath.map(c => `<button data-entry="${esc(c.id)}">${icon('footprints')}${esc(c.title)}</button>`).join('')}
          ${button('consequence', 'plus', 'Dodaj konsekwencję')}</div>` : ''}
      </div>
      ${sidebar(e, ctx, reader)}
    </div>
  </article>`
  const sheet = el.querySelector('.ed-sheet')
  prepareSections(sheet)
  const selected = () => {
    const selection = window.getSelection()
    const area = sheet.querySelector('.ed-reader')
    return selection && area.contains(selection.anchorNode) && area.contains(selection.focusNode)
      ? selection.toString().trim() : ''
  }
  const share = sheet.querySelector('[data-action="share"]')
  share.title = 'Możesz najpierw zaznaczyć fragment opisu'
  let fragment = ''
  share.onpointerdown = () => { fragment = selected() }
  share.onpointercancel = () => { fragment = '' }
  sheet.onclick = event => {
    const item = event.target.closest('button, a[data-entry]')
    if (!item) return
    const { entry: id, anchor, missing, action } = item.dataset
    if (id) {
      event.preventDefault()
      if (id !== e.id) return ctx.go('entry', id)
      const destination = anchor && [...sheet.querySelectorAll('h1,h2,h3,h4,h5,h6')]
        .find(h => !collator.compare(h.textContent.trim(), anchor.trim()))
      const visible = destination?.closest('details:not([open])') || destination || sheet
      return visible.scrollIntoView()
    }
    if (missing) {
      const title = missing.split('/').pop().replace(/\.md$/i, '')
      return ctx.create('notatka', title === missing ? { title } : { title, aliases: [missing] })
    }
    switch (action) {
      case 'graph': return ctx.go('graph', e.id)
      case 'edit': return ctx.edit(e)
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
}
