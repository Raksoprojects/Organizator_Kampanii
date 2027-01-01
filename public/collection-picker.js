import {categories, dialog, esc, icon} from './common.js'
import {lookup} from './views.js'

export function pickCards(ctx, folder, save) {
  const existing = new Set(folder.entries)
  const available = ctx.entries.filter(e => !e.deleted && !existing.has(e.id))
    .map(e => e.aliases && e.tags ? e : {...e, aliases:e.aliases || [], tags:e.tags || []})
  const kinds = Object.keys(categories).filter(k => available.some(e => e.kind === k))
  const chosen = new Map()
  const size = 40
  let matches, page, saving = false
  const d = dialog('Dodaj karty', `<form>
    <p class="cp-target">${icon('folder')}<strong>${esc(folder.title)}</strong></p>
    <div class="cp-tools">
      <input type="search" autofocus placeholder="Tytuł, alias, tag lub treść…" aria-label="Szukaj kart">
      <select aria-label="Rodzaj karty"><option value="">Wszystkie rodzaje</option>
      ${kinds.map(k => `<option value="${esc(k)}">${esc(categories[k][0])}</option>`).join('')}</select>
    </div>
    <div class="cp-pages">
      <small role="status"></small>
      <button type="button" data-prev aria-label="Poprzednia strona">${icon('chevron-left')}</button>
      <button type="button" data-next aria-label="Następna strona">${icon('chevron-right')}</button>
    </div>
    <div class="cp-results" role="group" aria-label="Dostępne karty"></div>
    <div class="cp-chosen" role="group" aria-label="Wybrane karty" hidden></div>
    <p role="alert" class="error"></p>
    <footer><button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary" disabled>${icon('plus')} Dodaj karty <span></span></button>
    </footer>
  </form>`)
  d.classList.add('co-picker')
  const find = css => d.querySelector(css)
  const form = find('form'), search = find('input'), kind = find('select')
  const results = find('.cp-results'), chips = find('.cp-chosen')
  const submit = find('[type=submit]'), error = find('[role=alert]')

  function draw() {
    const start = page * size
    find('[data-prev]').disabled = !page
    find('[data-next]').disabled = start + size >= matches.length
    find('[role=status]').textContent = matches.length
      ? `${start+1}–${Math.min(start+size,matches.length)} z ${matches.length}` : 'Brak wyników'
    results.innerHTML = matches.slice(start, start + size).map((e, i) => {
      const [,glyph, name] = categories[e.kind]
      const subtitle = [name,e.status,e.date,e.meta?.tylko_mg && 'Tylko MG'].filter(Boolean).join(' · ')
      return `<label><input type="checkbox" value="${esc(e.id)}" data-index="${start+i}" ${chosen.has(e.id)?'checked':''}>
        ${icon(glyph)}<span>${esc(e.title)}<small>${esc(subtitle)}</small></span></label>`
    }).join('') || `<p class="muted">${available.length?'Zmień rodzaj karty lub wyszukiwaną frazę.':'Brak nowych kart do dodania w tej kategorii.'}</p>`
    results.scrollTop = 0
    window.lucide.createIcons({root:results})
  }
  function filter() {
    page = 0
    const rows = kind.value ? available.filter(e => e.kind === kind.value) : available
    matches = lookup(rows, search.value, ctx.bodies)
    draw()
  }
  function updateSelection() {
    chips.hidden = !chosen.size
    chips.innerHTML = [...chosen.values()].map(e =>
      `<button type="button" data-unpick="${esc(e.id)}" aria-label="Odznacz ${esc(e.title)}"><span>${esc(e.title)}</span>${icon('x')}</button>`
    ).join('')
    window.lucide.createIcons({root:chips})
    submit.disabled = !chosen.size
    submit.querySelector('span').textContent = '· ' + chosen.size
  }
  results.onchange = event => {
    const box = event.target
    const e = matches[Number(box.dataset.index)]
    if (box.checked) chosen.set(e.id,e)
    else chosen.delete(e.id)
    updateSelection()
    if (box.checked) chips.scrollTop = chips.scrollHeight
  }
  chips.onclick = event => {
    const button = event.target.closest('[data-unpick]')
    if (!button) return
    const id = button.dataset.unpick
    chosen.delete(id)
    const box = [...results.querySelectorAll('input')].find(input => input.value === id)
    if (box) box.checked = false
    updateSelection()
    const focusTarget = box || search
    focusTarget.focus({preventScroll:true})
  }
  find('[data-prev]').onclick = () => { page--; draw() }
  find('[data-next]').onclick = () => { page++; draw() }
  search.oninput = kind.onchange = filter
  search.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      results.querySelector('input')?.focus()
    }
  }
  find('[data-cancel]').onclick = () => d.close()
  d.oncancel = event => { if (saving) event.preventDefault() }
  form.onsubmit = async event => {
    event.preventDefault()
    if (saving || !chosen.size) return
    saving = d.inert = true
    error.textContent = ''
    try {
      await save([...chosen.keys()])
      d.close()
    } catch (err) {
      error.textContent = err.message
    } finally {
      saving = d.inert = false
    }
  }
  filter()
  updateSelection()
  return d
}
