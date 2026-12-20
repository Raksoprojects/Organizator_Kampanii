import { byTitle, categories, clean, dialog, esc, icon } from './common.js'
import { chapterName, chapterOf, confirmed, isOpen } from './dates.js'
import { fold } from './links.js'

const isScene = e => e.kind === 'wydarzenie'
const isFact = e => isScene(e) && confirmed(e)
const byScene = (a, b) => (a.order || Infinity) - (b.order || Infinity) || byTitle(a, b)

function materials(ctx) {
  const all = ctx.entries.filter(e => !e.deleted && e.id !== ctx.sessionId && e.kind !== 'szablon'
    && (!isScene(e) || isFact(e) || isOpen(e)))
  const facts = all.filter(isFact).sort((a, b) => (b.order || 0) - (a.order || 0) || byTitle(a, b))
  const handy = new Set()
  const related = new Set()
  for (const e of facts.slice(0, 5)) {
    handy.add(e)
    for (const id of ctx.index.links.get(e.id) || []) related.add(id)
    for (const id of ctx.index.backlinks.get(e.id) || []) related.add(id)
  }
  for (const e of all) {
    if (related.has(e.id) && ['lokacja', 'bn'].includes(e.kind)) handy.add(e)
  }
  for (const e of all) {
    if (e.kind === 'bg' || e.pinned || (e.kind === 'wątek' && ['aktywny', 'otwarty'].includes(e.status))
      || (e.kind === 'konsekwencja' && isOpen(e))) handy.add(e)
  }
  const groups = [
    ['Pod ręką', [...handy]],
    ['Wszystkie materiały', all],
    ['Sugerowany przebieg', all.filter(e => isScene(e) && !confirmed(e)).sort(byScene)],
    ['Historia świata', facts],
    ['Przypięte', all.filter(e => e.pinned)],
    ...Object.keys(categories).filter(k => k !== 'wydarzenie').map(k => [categories[k][0], all.filter(e => e.kind === k)])
  ]
  return groups
}

function describe(e) {
  const chapter = chapterOf(e)
  const kind = isScene(e) ? (isFact(e) ? 'Historia świata' : 'Propozycja') : categories[e.kind][2]
  return [kind, chapter && chapterName(chapter), !isScene(e) && e.status, clean(e.date),
    (e.kind === 'sekret' || e.meta?.tylko_mg) && 'Tylko MG'].filter(Boolean).join(' · ')
}

export function pickMaterials(ctx) {
  const groups = materials(ctx)
  const d = dialog('Dodaj materiały', `<div class="sp-tools">
    <select aria-label="Grupa materiałów">${groups.map(([label, entries], n) =>
      `<option value="${n}" ${entries.length || n === 1 ? '' : 'disabled'}>${esc(label)} (${entries.length})</option>`).join('')}</select>
    <input type="search" autofocus aria-label="Szukaj materiałów" placeholder="Nazwa, alias, rozdział lub tag…">
  </div>
  <div class="sp-summary"><small data-results aria-live="polite"></small><small>Tylko MG</small></div>
  <div class="sp-list"></div>
  <p class="error" role="alert"></p>
  <footer class="row"><span role="status">Dodano · 0</span>
    <button class="primary" data-done>${icon('check')} Gotowe</button>
  </footer>`)
  d.classList.add('sp-dialog')
  const group = d.querySelector('select'), search = d.querySelector('input')
  const list = d.querySelector('.sp-list'), error = d.querySelector('[role=alert]')
  const added = new Set(), keys = new Map()
  const selected = id => added.has(id) || ctx.hasCard(id)
  if (!groups[0][1].length) group.value = '1'

  function matches(e, words) {
    if (!keys.has(e)) {
      const n = chapterOf(e)
      keys.set(e, fold([e.title, e.aliases, e.tags, describe(e), n && 'rozdział ' + n].filter(Boolean).join(' ')))
    }
    return words.every(w => keys.get(e).includes(w))
  }
  function row(e) {
    const chosen = selected(e.id)
    return `<button data-material="${esc(e.id)}" ${chosen ? 'disabled' : ''}>
      ${icon(categories[e.kind][1])}
      <span><strong>${esc(e.title)}</strong><small>${esc(describe(e))}</small></span>
      <span class="sp-action">${chosen ? icon('check') + ' Dodano' : icon('plus') + ' Dodaj'}</span>
    </button>`
  }
  let limit
  function render(more = false) {
    const words = fold(search.value).trim().split(/\s+/).filter(Boolean)
    // Pierwsze wyszukiwanie obejmuje całą bibliotekę, także niewidoczne tu wpisy.
    const number = words.length && group.value === '0' ? 1 : Number(group.value)
    const [label, groupItems] = groups[number]
    const rows = words.length ? groupItems.filter(e => matches(e, words)) : groupItems
    const start = more ? limit : 0
    limit = start + 40
    d.querySelector('[data-results]').textContent = label + ' · ' + rows.length
    if (more) list.querySelector('[data-more]').remove()
    else { list.replaceChildren(); list.scrollTop = 0 }
    list.insertAdjacentHTML('beforeend', rows.slice(start, limit).map(row).join('')
      || '<p class="muted">Brak materiałów. Zmień grupę lub wyszukiwaną frazę.</p>')
    if (rows.length > limit) list.insertAdjacentHTML('beforeend', '<button data-more>Pokaż kolejne</button>')
    window.lucide.createIcons({root: list})
    if (more) list.children[start]?.focus()
  }
  search.oninput = group.onchange = () => render()
  list.onclick = event => {
    if (event.target.closest('[data-more]')) return render(true)
    const button = event.target.closest('[data-material]')
    if (!button || button.disabled) return
    const id = button.dataset.material
    error.textContent = ''
    try {
      if (!ctx.addCard(id)) {
        error.textContent = 'Nie dodano karty. Sprawdź limit materiałów na ekranie MG.'
        return
      }
      added.add(id)
      button.disabled = true
      button.querySelector('.sp-action').innerHTML = icon('check') + ' Dodano'
      window.lucide.createIcons({root: button})
      d.querySelector('[role=status]').textContent = 'Dodano · ' + added.size
    } catch (err) {
      error.textContent = err.message
    }
  }
  d.querySelector('[data-done]').onclick = () => d.close()
  render()
  return d
}
