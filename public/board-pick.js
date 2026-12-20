import { categories, clean, dialog, esc, icon } from './common.js'
import { chapterName, chapterOf, confirmed, isOpen } from './dates.js'
import { fold } from './links.js'

const isFact = e => e.kind === 'wydarzenie' && confirmed(e)
const isProposal = e => e.kind === 'wydarzenie' && isOpen(e)
const privateCard = e => e.kind === 'sekret' || e.meta?.tylko_mg === true

function describe(e) {
  const chapter = chapterOf(e)
  const label = isFact(e) ? 'Fakt' : isProposal(e) ? 'Propozycja' : e.status
  return [categories[e.kind]?.[2], label, clean(e.date), chapter && chapterName(chapter),
    privateCard(e) && 'Tylko MG'].filter(Boolean).join(' · ')
}

export function pickBoardCards(ctx, existing, limit, onAdd) {
  const entries = ctx.entries.filter(e => !e.deleted)
  const selected = new Set(), keys = new Map()
  const groups = [
    ['Wszystkie karty', entries],
    ['Przypięte', entries.filter(e => e.pinned)],
    ['Historia świata', entries.filter(isFact)],
    ['Sugerowany przebieg', entries.filter(isProposal)],
    ['Tylko MG', entries.filter(privateCard)],
    ...Object.entries(categories).map(([kind, [name]]) => [name, entries.filter(e => e.kind === kind)])
  ].filter(([, items], i) => !i || items.length)
  const d = dialog('Dodaj karty do tablicy', `<div class="bp-tools">
    <select aria-label="Grupa kart">
      ${groups.map(([name, items], i) => `<option value="${i}">${esc(name)} (${items.length})</option>`).join('')}
      <option value="selected">Zaznaczone</option>
    </select>
    <input type="search" aria-label="Szukaj kart" placeholder="Tytuł, alias, data lub tag…" autofocus>
  </div>
  <div class="bp-summary"><small data-results aria-live="polite"></small><small>Tablica tylko dla MG</small></div>
  <div class="bp-list"></div>
  <p class="error" role="alert"></p>
  <footer class="row"><span role="status"></span>
    <button class="primary" data-confirm-pick disabled>${icon('plus')} Dodaj karty</button>
  </footer>`)
  d.classList.add('bp-dialog')
  const group = d.querySelector('select'), search = d.querySelector('input')
  const list = d.querySelector('.bp-list'), error = d.querySelector('[role=alert]')
  const confirm = d.querySelector('[data-confirm-pick]')

  function matches(e, words) {
    if (!keys.has(e)) {
      const chapter = chapterOf(e)
      keys.set(e, fold([e.title, e.aliases, e.tags, describe(e), chapter && 'rozdział ' + chapter]
        .filter(Boolean).join(' ')))
    }
    return words.every(w => keys.get(e).includes(w))
  }
  function row(e) {
    const added = existing.has(e.id)
    return `<button data-pick-card="${esc(e.id)}" ${added ? 'disabled' : 'aria-pressed="false"'}>
      ${icon(categories[e.kind]?.[1] || 'file')}
      <span><strong>${esc(e.title)}</strong><small>${esc(describe(e))}</small></span>
      ${added ? '<small>Na tablicy</small>' : `<span class="bp-mark">${icon('check')}</span>`}
    </button>`
  }
  function update() {
    const full = selected.size >= limit
    for (const button of list.querySelectorAll('[data-pick-card][aria-pressed]')) {
      const active = selected.has(button.dataset.pickCard)
      button.setAttribute('aria-pressed', String(active))
      button.disabled = full && !active
    }
    confirm.disabled = !selected.size
    d.querySelector('[role=status]').textContent = limit <= 0 ? 'Tablica jest pełna'
      : `Zaznaczono ${selected.size} z ${limit}`
  }
  let visible
  function render(more = false) {
    const words = fold(search.value).trim().split(/\s+/).filter(Boolean).map(w => w.replace(/^#/, ''))
    const items = group.value === 'selected' ? entries.filter(e => selected.has(e.id)) : groups[group.value][1]
    const rows = words.length ? items.filter(e => matches(e, words)) : items
    const start = more ? visible : 0
    visible = start + 40
    d.querySelector('[data-results]').textContent = `Wyniki · ${rows.length}`
    if (more) list.querySelector('[data-more]').remove()
    else { list.replaceChildren(); list.scrollTop = 0 }
    list.insertAdjacentHTML('beforeend', rows.slice(start, visible).map(row).join('')
      || '<p class="muted">Brak kart. Zmień grupę lub wyszukiwaną frazę.</p>')
    if (rows.length > visible) list.insertAdjacentHTML('beforeend', '<button data-more>Pokaż kolejne</button>')
    update()
    window.lucide.createIcons({root: list})
    if (more) list.children[start]?.focus()
  }
  search.oninput = () => render()
  group.onchange = () => {
    if (group.value === 'selected') search.value = ''
    render()
  }
  list.onclick = event => {
    if (event.target.closest('[data-more]')) return render(true)
    const button = event.target.closest('[data-pick-card]')
    if (!button || button.disabled) return
    error.textContent = ''
    const id = button.dataset.pickCard
    if (selected.has(id)) selected.delete(id)
    else if (selected.size < limit) selected.add(id)
    if (group.value === 'selected') render()
    else update()
  }
  confirm.onclick = () => {
    if (!selected.size || confirm.disabled) return
    confirm.disabled = true
    try {
      onAdd([...selected])
      d.close()
    } catch (err) {
      error.textContent = err.message
      confirm.disabled = false
    }
  }
  render()
  return d
}
