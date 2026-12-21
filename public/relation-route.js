import { categories, dialog, esc, icon } from './common.js'
import { fold } from './links.js'
import { badge } from './relation-map.js'
import { relationPath } from './relation-path.js'
import { isPerson, relationTypes } from './relation-types.js'

const pageSize = 20

function card(entry, pick = false) {
  const detail = [categories[entry.kind][2], entry.path].filter(Boolean).join(' · ')
  return `<button ${pick ? 'data-pick' : 'data-card'}="${esc(entry.id)}" title="${pick ? 'Pokaż połączenie' : 'Otwórz kartę'}">
    ${badge(entry)}<span>${esc(entry.title)}<small>${esc(detail)}</small></span>
    ${icon(pick ? 'chevron-right' : 'arrow-up-right')}</button>`
}

function link({ edge, from }) {
  const type = relationTypes[edge.kind]
  const forward = edge.from === from
  const first = forward ? type.from : type.to
  const last = forward ? type.to : type.from
  const arrow = type.symmetric ? '↔' : forward ? '→' : '←'
  return `<div class="rel-route-link" style="--wire:${type.color}">
    <strong>${type.title}</strong><small>${first} ${arrow} ${last}</small></div>`
}

export function showRelationPath(ctx, edges, focusId) {
  const byId = ctx.index.byId, source = byId.get(focusId)
  const targets = ctx.entries.filter(e => !e.deleted && e.id !== focusId && (isPerson(e) || e.kind === 'frakcja'))
    .map(entry => ({ entry, text: fold([entry.title, entry.aliases].join(' ')) }))
  const d = dialog('Znajdź połączenie', `
    <div data-search class="stack">
      <p class="muted">Karta początkowa · <strong>${esc(source.title)}</strong></p>
      <label>Wybierz osobę lub frakcję<input type="search" placeholder="Nazwa lub alias" autocomplete="off" autofocus></label>
      <div class="rel-route-options"></div>
      <div class="row"><small role="status"></small>
        <button data-prev aria-label="Poprzednie karty">${icon('chevron-left')}</button>
        <button data-next aria-label="Następne karty">${icon('chevron-right')}</button>
      </div>
    </div>
    <div data-preview hidden>
      <div class="row"><strong role="status"></strong><button data-back>${icon('search')} Zmień cel</button></div>
      <div class="rel-route-chain"></div>
    </div>`)
  d.classList.add('rel-route')
  const search = d.querySelector('[data-search]'), input = search.querySelector('input')
  const list = search.querySelector('.rel-route-options'), status = search.querySelector('[role=status]')
  const prev = search.querySelector('[data-prev]'), next = search.querySelector('[data-next]')
  const preview = d.querySelector('[data-preview]'), back = preview.querySelector('[data-back]')
  const chain = preview.querySelector('.rel-route-chain')
  let matches, start

  function page(offset) {
    start = offset
    const rows = matches.slice(start, start + pageSize)
    list.innerHTML = rows.map(({ entry }) => card(entry, true)).join('')
    list.hidden = !rows.length
    list.scrollTop = 0
    prev.hidden = next.hidden = matches.length <= pageSize
    prev.disabled = start === 0
    next.disabled = start + rows.length >= matches.length
    status.textContent = matches.length ? `${start + 1}–${start + rows.length} z ${matches.length}`
      : targets.length ? 'Brak wyników. Zmień wyszukiwaną frazę.' : 'Brak innych osób lub frakcji.'
    window.lucide.createIcons({ root: list })
  }
  prev.onclick = () => { page(start - pageSize); list.firstElementChild.focus() }
  next.onclick = () => { page(start + pageSize); list.firstElementChild.focus() }
  input.oninput = () => {
    const words = fold(input.value).trim().split(/\s+/).filter(Boolean)
    matches = targets.filter(({ text }) => words.every(word => text.includes(word)))
    page(0)
  }
  input.onkeydown = event => {
    if (event.key !== 'Enter' || event.isComposing) return
    event.preventDefault()
    if (matches.length === 1) list.firstElementChild.click()
    else list.firstElementChild?.focus()
  }
  list.onclick = event => {
    const button = event.target.closest('[data-pick]')
    if (!button) return
    const id = button.dataset.pick
    const path = relationPath(edges, focusId, id)
    search.hidden = true
    preview.hidden = false
    preview.querySelector('[role=status]').textContent = path
      ? `Najkrótsze połączenie · ${path.length} ${path.length === 1 ? 'więź' : 'więzi'}`
      : 'Brak połączenia'
    chain.innerHTML = card(source) + (path
      ? path.map(step => link(step) + card(byId.get(step.to))).join('')
      : `<p class="muted">Tych kart nie łączy żadna aktywna relacja, nawet pośrednio.</p>${card(byId.get(id))}`)
    chain.scrollTop = 0
    window.lucide.createIcons({ root: chain })
    back.focus()
  }
  back.onclick = () => {
    preview.hidden = true
    search.hidden = false
    input.focus()
    input.select()
  }
  chain.onclick = event => {
    const button = event.target.closest('[data-card]')
    if (!button) return
    d.close()
    ctx.go('entry', button.dataset.card)
  }
  input.oninput()
  input.focus()
  return d
}
