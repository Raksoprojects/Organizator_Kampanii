import { categories, esc, icon, icons } from './common.js'
import { fold } from './links.js'

const pageSize = 20
const cardsPerPage = 6
const compare = new Intl.Collator('pl', { numeric: true }).compare
const key = name => name.trim().normalize('NFC').toLowerCase().replaceAll('\\', '/').replace(/\.md$/, '')

function groupsFor({ byId, missing }) {
  const groups = new Map()
  for (const [id, targets] of missing) {
    const source = byId.get(id)
    if (!source) continue
    for (const title of targets) {
      const name = key(title)
      if (!name) continue
      if (!groups.has(name)) groups.set(name, { title, sources: new Set(), matches: new Set() })
      groups.get(name).sources.add(source)
    }
  }
  if (!groups.size) return []

  // Indeks zawiera tylko cele nierozpoznane. Szukamy możliwych konfliktów
  // wśród tytułów, aliasów i końcowych fragmentów ścieżki z Obsidiana.
  for (const entry of byId.values()) {
    groups.get(key(entry.title))?.matches.add(entry)
    const aliases = Array.isArray(entry.aliases) ? entry.aliases : [entry.aliases]
    for (const alias of aliases) {
      if (typeof alias === 'string') groups.get(key(alias))?.matches.add(entry)
    }
    if (!entry.path) continue
    const parts = key(entry.path).split('/')
    for (let i = 0; i < parts.length; i++) {
      groups.get(parts.slice(i).join('/'))?.matches.add(entry)
    }
  }
  const byTitle = (a, b) => compare(a.title, b.title)
  return [...groups.values()].map(({ title, sources, matches }) => ({
    title,
    sources: [...sources].sort(byTitle),
    matches: [...matches].sort(byTitle),
    conflict: matches.size > 1,
    search: fold([title, ...Array.from(sources, e => e.title)].join(' ')),
  })).sort((a, b) => b.sources.length - a.sources.length || byTitle(a, b))
}

function pager(group, offset, size, total) {
  return `<div class="row review-pages">
    <span class="muted">${offset + 1}–${Math.min(offset + size, total)} z ${total}</span>
    <button data-list="${group}" data-step="-1" aria-label="Poprzednia strona" ${offset ? '' : 'disabled'}>${icon('chevron-left')}</button>
    <button data-list="${group}" data-step="1" aria-label="Następna strona" ${offset + size >= total ? 'disabled' : ''}>${icon('chevron-right')}</button>
  </div>`
}

function cardList(label, list, items, offset) {
  return `<div class="review-cards">
    <div class="row"><strong>${label} (${items.length})</strong>
      ${items.length > cardsPerPage ? pager(list, offset, cardsPerPage, items.length) : ''}
    </div>
    ${items.slice(offset, offset + cardsPerPage).map(entry => {
      const [, symbol, kind] = categories[entry.kind] ?? categories.notatka
      return `<button data-review-card="${esc(entry.id)}">
        ${icon(symbol)}
        <span><b>${esc(entry.title)}</b><small>${esc(kind)}${entry.path ? ' · ' + esc(entry.path) : ''}</small></span>
        ${icon('arrow-up-right')}
      </button>`
    }).join('')}
  </div>`
}

export function showReview(el, ctx) {
  const groups = groupsFor(ctx.index)
  const conflicts = groups.filter(g => g.conflict).length
  const header = '<div class="view-head"><h1>Brakujące linki</h1></div>'
  if (!groups.length) {
    el.innerHTML = header + `<div class="panel empty">${icon('circle-check')}<p>Wszystkie linki do kart mają jednoznaczny cel.</p></div>`
    icons()
    return
  }
  el.innerHTML = `${header}
    <section class="review">
      <p class="muted">Wybierz cel, aby sprawdzić, które karty do niego odsyłają. Najczęściej przywoływane cele są na początku listy.</p>
      <div class="filters">
        <input type="search" aria-label="Szukaj celu lub karty źródłowej" placeholder="Szukaj celu lub karty źródłowej…">
        <select aria-label="Rodzaj problemu">
          <option value="">Wszystkie cele (${groups.length})</option>
          <option value="missing">Brak karty (${groups.length - conflicts})</option>
          <option value="conflict">Konflikt nazw (${conflicts})</option>
        </select>
      </div>
      <div class="panel review-results"></div>
      <div class="review-footer" aria-live="polite"></div>
    </section>`
  const root = el.querySelector('.review')
  const input = root.querySelector('input'), filter = root.querySelector('select')
  const output = root.querySelector('.review-results'), footer = root.querySelector('.review-footer')
  const offsets = { targets: 0, matches: 0, sources: 0 }
  let visible = groups, active = null

  function detail(group) {
    return `<div class="review-detail">
      ${group.conflict
        ? `<p class="muted">Kilka kart pasuje do tej nazwy. W karcie źródłowej użyj pełnej ścieżki lub unikalnego aliasu.</p>
           ${cardList('Pasujące karty', 'matches', group.matches, offsets.matches)}`
        : `<button class="primary" data-review-create>${icon('file-plus-2')} Utwórz notatkę</button>`}
      ${cardList('Karty źródłowe', 'sources', group.sources, offsets.sources)}
    </div>`
  }
  function render() {
    const start = offsets.targets
    output.innerHTML = visible.slice(start, start + pageSize).map((group, i) => `
      <article>
        <button class="review-target" data-target="${start + i}" aria-expanded="${group === active}">
          <span class="sigil ${group.conflict ? 's3' : ''}">${icon(group.conflict ? 'split' : 'unlink')}</span>
          <span class="review-name"><strong>${esc(group.title)}</strong><small>Karty źródłowe · ${group.sources.length}</small></span>
          <span class="badge ${group.conflict ? 'red' : ''}">${group.conflict ? 'Konflikt nazw' : 'Brak karty'}</span>
          ${icon(group === active ? 'chevron-up' : 'chevron-down')}
        </button>
        ${group === active ? detail(group) : ''}
      </article>`).join('') || '<p class="empty">Brak wyników dla tych filtrów.</p>'
    footer.innerHTML = visible.length > pageSize
      ? pager('targets', start, pageSize, visible.length)
      : 'Liczba celów · ' + visible.length
    icons()
  }
  input.oninput = filter.onchange = () => {
    const terms = fold(input.value).trim().split(/\s+/)
    visible = groups.filter(group => (!filter.value || group.conflict === (filter.value === 'conflict'))
      && terms.every(term => group.search.includes(term)))
    offsets.targets = 0
    active = null
    render()
  }
  root.onclick = event => {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const { reviewCard, reviewCreate, target, list, step } = button.dataset
    if (reviewCard) return ctx.go('entry', reviewCard)
    if (reviewCreate !== undefined && active && !active.conflict) {
      return ctx.create('notatka', { title: active.title.replace(/\.md$/i, '') })
    }
    if (target !== undefined) {
      active = visible[target] === active ? null : visible[target]
      offsets.matches = offsets.sources = 0
      render()
      output.querySelector(`[data-target="${target}"]`).focus()
    } else if (list) {
      offsets[list] += Number(step) * (list === 'targets' ? pageSize : cardsPerPage)
      if (list === 'targets') active = null
      render()
      if (list === 'targets') {
        output.querySelector('.review-target').focus()
        output.scrollIntoView?.({ block: 'start' })
      } else {
        const next = output.querySelector(`[data-list="${list}"][data-step="${step}"]`)
        const control = next.disabled ? output.querySelector(`[data-list="${list}"]:enabled`) : next
        control.focus()
      }
    }
  }
  render()
}
