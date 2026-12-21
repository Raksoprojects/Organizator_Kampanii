import { categories, dialog, esc, icon } from './common.js'
import { fold } from './links.js'
import { modes, relationTypes, validEnd } from './relation-types.js'

const pageSize = 12

function cardField(side) {
  return `<div data-side="${side}">
    <label><span data-role></span><input name="${side}" type="search" placeholder="Nazwa lub alias"></label>
    <div class="row rel-chosen" hidden>
      ${icon('check')}<small></small><button type="button" class="bare" data-change>Zmień</button>
    </div>
    <div data-options>
      <div class="rel-results"></div>
      <div class="row rel-pager">
        <small role="status"></small>
        <button type="button" data-prev aria-label="Poprzednie karty">${icon('chevron-left')}</button>
        <button type="button" data-next aria-label="Następne karty">${icon('chevron-right')}</button>
      </div>
    </div>
  </div>`
}

function typeOptions() {
  return Object.entries(modes).map(([mode, { label }]) => `<optgroup label="${esc(label)}">${Object.entries(relationTypes)
    .filter(([, type]) => type.mode === mode)
    .map(([key, type]) => `<option value="${esc(key)}">${esc(type.title)}</option>`).join('')}</optgroup>`).join('')
}

export function relationEditor(ctx, initial, onSave) {
  const d = dialog(initial.id ? 'Edytuj relację' : 'Nowa relacja', `<form class="rel-editor stack" autocomplete="off">
    <div class="rel-type">
      <label>Rodzaj relacji<select name="kind">${typeOptions()}</select></label>
      <button type="button" data-swap>${icon('arrow-left-right')} Odwróć kierunek</button>
    </div>
    <div class="rel-ends">${cardField('from')}${cardField('to')}</div>
    <label><span class="row">${icon('lock-keyhole')} Prywatna notatka MG <small data-count></small></span>
      <textarea name="note" maxlength="2000" rows="3"></textarea>
    </label>
    <p class="error" role="alert"></p>
    <div class="row end">
      <button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary">${icon('check')} <span aria-live="polite">Zapisz</span></button>
    </div>
  </form>`)
  d.classList.add('rel-editor-dialog')
  const form = d.querySelector('form')
  const { kind, note } = form.elements
  const swap = form.querySelector('[data-swap]'), error = form.querySelector('[role=alert]')
  const submit = form.querySelector('[type=submit]'), cancel = form.querySelector('[data-cancel]')
  const close = d.querySelector('[data-close]')
  const selected = { from: ctx.index.byId.get(initial.from), to: ctx.index.byId.get(initial.to) }
  const keys = new Map()
  if (Object.hasOwn(relationTypes, initial.kind)) kind.value = initial.kind
  note.value = initial.note ?? ''
  note.oninput = () => { form.querySelector('[data-count]').textContent = note.value.length + ' / ' + note.maxLength }
  note.oninput()

  function matches(entry, words) {
    if (!words.length) return true
    if (!keys.has(entry)) keys.set(entry, fold([entry.title, entry.aliases].join(' ')))
    return words.every(word => keys.get(entry).includes(word))
  }

  function bindSide(side, other) {
    const box = form.querySelector(`[data-side=${side}]`), input = form.elements[side]
    const chosen = box.querySelector('.rel-chosen'), options = box.querySelector('[data-options]')
    const list = box.querySelector('.rel-results'), status = box.querySelector('[role=status]')
    const prev = box.querySelector('[data-prev]'), next = box.querySelector('[data-next]')
    let rows, start
    function page(offset) {
      start = offset
      list.innerHTML = rows.slice(start, start + pageSize).map(e => {
        const aliases = Array.isArray(e.aliases) ? e.aliases.join(', ') : e.aliases
        const detail = [categories[e.kind][2], aliases].filter(Boolean).join(' · ')
        return `<button type="button" data-pick="${esc(e.id)}">
          <strong>${esc(e.title)}</strong><small>${esc(detail)}</small></button>`
      }).join('')
      list.hidden = !rows.length
      list.scrollTop = 0
      prev.hidden = next.hidden = rows.length <= pageSize
      prev.disabled = !start
      next.disabled = start + pageSize >= rows.length
      status.textContent = rows.length ? `${start + 1}–${Math.min(start + pageSize, rows.length)} z ${rows.length}`
        : input.value.trim() ? 'Brak wyników. Zmień wyszukiwaną frazę.' : 'Brak innych kart tego typu.'
    }
    prev.onclick = () => { page(start - pageSize); list.firstElementChild.focus() }
    next.onclick = () => { page(start + pageSize); list.firstElementChild.focus() }
    list.onclick = event => {
      const button = event.target.closest('[data-pick]')
      if (!button) return
      selected[side] = ctx.index.byId.get(button.dataset.pick)
      refresh()
      if (selected[other]) note.focus()
      else form.elements[other].focus()
    }
    input.oninput = () => {
      if (!selected[side]) return render()
      selected[side] = null
      refresh()
    }
    input.onkeydown = event => {
      if (event.key !== 'Enter' || event.isComposing || selected[side]) return
      event.preventDefault()
      if (rows.length === 1) list.firstElementChild.click()
      else list.firstElementChild?.focus()
    }
    box.querySelector('[data-change]').onclick = () => {
      input.value = ''
      input.oninput()
      input.focus()
    }
    function render() {
      const type = relationTypes[kind.value], entry = selected[side]
      box.querySelector('[data-role]').textContent = type[side] + (type.symmetric ? (side === 'from' ? ' 1' : ' 2') : '')
      chosen.hidden = !entry
      options.hidden = !!entry
      if (entry) {
        input.value = entry.title
        chosen.querySelector('small').textContent = categories[entry.kind][2]
        list.replaceChildren()
        return
      }
      const words = fold(input.value).trim().split(/\s+/).filter(Boolean)
      rows = ctx.entries.filter(e => !e.deleted && e.id !== selected[other]?.id &&
        validEnd(kind.value, side, e) && matches(e, words))
      page(0)
    }
    return render
  }
  const renderFrom = bindSide('from', 'to'), renderTo = bindSide('to', 'from')
  function refresh() {
    error.textContent = ''
    renderFrom()
    renderTo()
    const { from, to } = selected
    swap.hidden = relationTypes[kind.value].symmetric || ['member', 'leader'].includes(kind.value)
    swap.disabled = !from && !to
    submit.disabled = !from || !to
  }

  kind.onchange = () => {
    // Po zmianie rodzaju zachowaj kartę również wtedy, gdy pasuje tylko do drugiej roli.
    const { from, to } = selected
    const fits = (side, e) => !e?.deleted && validEnd(kind.value, side, e)
    selected.from = fits('from', from) ? from : null
    selected.to = fits('to', to) ? to : null
    if (!selected.from && !selected.to) {
      if (fits('from', to)) selected.from = to
      if (fits('to', from)) selected.to = from
    }
    if (selected.from && selected.from.id === selected.to?.id) selected.to = null
    form.elements.from.value = form.elements.to.value = ''
    refresh()
  }
  swap.onclick = () => {
    if (swap.hidden) return
    const { from, to } = form.elements
    const oldFrom = selected.from, oldQuery = from.value
    selected.from = selected.to
    selected.to = oldFrom
    from.value = to.value
    to.value = oldQuery
    refresh()
  }
  kind.onchange()
  cancel.onclick = () => d.close()
  d.oncancel = event => { if (form.inert) event.preventDefault() }
  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled || form.inert) return
    const { from, to } = selected
    error.textContent = ''
    form.inert = close.disabled = cancel.disabled = submit.disabled = true
    submit.querySelector('span').textContent = 'Zapisuję…'
    try {
      await onSave({ ...(initial.id ? { id: initial.id } : {}), from: from.id, to: to.id, kind: kind.value, note: note.value })
      d.close()
    } catch (err) {
      form.inert = close.disabled = cancel.disabled = submit.disabled = false
      submit.querySelector('span').textContent = 'Zapisz'
      error.textContent = err.message || 'Nie udało się zapisać relacji.'
    }
  }
  if (!selected.from) form.elements.from.focus()
  else if (!selected.to) form.elements.to.focus()
  else kind.focus()
  return d
}
