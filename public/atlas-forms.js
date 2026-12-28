import { categories, confirmAction, dialog, esc, icon } from './common.js'
import { fold } from './links.js'

const symbols = {
  pin: 'Pinezka', town: 'Miejscowość', fort: 'Twierdza', danger: 'Zagrożenie',
  secret: 'Sekret', camp: 'Obóz', portal: 'Przejście', clue: 'Trop',
}
const compare = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' }).compare

function guardDismissal(d) {
  const form = d.querySelector('form')
  // Porównuj stan po wypełnieniu powiązań. Sam filtr kart nie zmienia oznaczenia.
  const initial = [...form.elements].filter(field => field.name && field.name !== 'search')
    .map(field => [field, field.value])
  const dirty = () => initial.some(([field, value]) => field.value !== value)
  function cancel() {
    if (form.inert) return
    if (!dirty()) return d.close()
    confirmAction('Odrzucić zmiany?', 'Formularz zawiera niezapisane zmiany.', 'Odrzuć', () => d.close())
  }
  const warn = ev => { if (d.open && (form.inert || dirty())) ev.preventDefault() }
  window.addEventListener('beforeunload', warn)
  d.addEventListener('close', () => window.removeEventListener('beforeunload', warn), { once: true })
  d.querySelector('[data-close]').onclick = form.querySelector('[data-cancel]').onclick = cancel
  d.oncancel = ev => { ev.preventDefault(); cancel() }
}

function openForm(title, fields, { onSave, onDelete, removeLabel, warning }) {
  const d = dialog(title, `<form class="stack" autocomplete="off">
    ${fields}
    <p class="error" role="alert"></p>
    <div class="row end">
      ${onDelete ? `<button type="button" class="danger" data-remove>${icon('trash-2')}${removeLabel}</button>` : ''}
      <button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary" title="Zapisz (Ctrl+S)">${icon('check')}<span aria-live="polite">Zapisz</span></button>
    </div>
  </form>`)
  d.classList.add('atlas-form')
  const form = d.querySelector('form')
  const close = d.querySelector('[data-close]'), submit = form.querySelector('[type=submit]')
  const status = submit.querySelector('span'), error = form.querySelector('.error')
  const remove = form.querySelector('[data-remove]')
  d.onkeydown = ev => {
    if (ev.isComposing || !(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 's') return
    ev.preventDefault()
    if (!submit.disabled) form.requestSubmit()
  }
  async function save(deleting = false) {
    if (submit.disabled) return
    error.textContent = ''
    try {
      const next = deleting ? null : onSave.read(form.elements)
      status.textContent = deleting ? 'Usuwam…' : 'Zapisuję…'
      close.disabled = submit.disabled = form.inert = true
      if (deleting) await onDelete()
      else await onSave.write(next)
      d.close()
    } catch (err) {
      close.disabled = submit.disabled = form.inert = false
      status.textContent = 'Zapisz'
      error.textContent = err.message || 'Nie udało się zapisać zmian.'
    }
  }
  form.onsubmit = ev => {
    ev.preventDefault()
    return save()
  }
  if (remove) remove.onclick = () => {
    const check = confirmAction(removeLabel.replace('Usuń', 'Usunąć') + '?', warning, 'Usuń', async () => {
      check.inert = true
      await save(true)
    })
    check.oncancel = ev => { if (check.inert) ev.preventDefault() }
  }
  return d
}

function bindTarget(form, ctx, entry, original) {
  const { target, search } = form.elements
  const status = form.querySelector('[role=status]')
  const cards = ctx.entries.filter(e => !e.deleted && e.id !== entry.id).map(e => ({
    entry: e, title: fold(e.title), detail: fold([e.aliases, e.path].join(' ')),
  })).sort((a, b) => compare(a.title, b.title))
  const option = e => `<option value="${esc(e.id)}">${esc(e.title)} · ${esc(categories[e.kind]?.[2])}${e.path ? ' · ' + esc(e.path) : ''}</option>`
  let matches
  function filter() {
    const selected = target.value || (target.options.length ? '' : original)
    const q = fold(search.value.trim())
    const words = q.split(/\s+/)
    matches = cards.filter(c => words.every(w => c.title.includes(w) || c.detail.includes(w)))
      .sort((a, b) => Number(b.title.startsWith(q)) - Number(a.title.startsWith(q)))
      .map(c => c.entry)
    const visible = matches.slice(0, 60)
    // Sama zmiana filtra nie może zerwać powiązania, nawet po przeniesieniu celu do kosza.
    let retained = ''
    if (selected && !visible.some(e => e.id === selected)) {
      const active = ctx.index.byId.get(selected)
      retained = active && !active.deleted ? option(active) :
        `<option value="${esc(selected)}">Karta niedostępna · zachowaj odnośnik</option>`
    }
    target.innerHTML = '<option value="">Bez odnośnika</option>' + retained + visible.map(option).join('')
    target.value = selected
    status.textContent = !matches.length ? 'Brak pasujących kart.' : matches.length > 60 ?
      'Widoczne 60 z ' + matches.length + '. Zawęź wyszukiwanie.' : ''
  }
  search.oninput = filter
  search.onkeydown = ev => {
    if (ev.isComposing || ev.key !== 'Enter') return
    ev.preventDefault()
    if (search.value.trim() && matches.length === 1) target.value = matches[0].id
    target.focus()
  }
  filter()
}

function bindRegionStyle(form) {
  const { color, fill, opacity } = form.elements
  const sample = form.querySelector('.atlas-opacity polygon')
  const value = form.querySelector('[data-opacity]')
  function refresh() {
    sample.setAttribute('stroke', color.value)
    sample.setAttribute('fill', fill.value)
    sample.setAttribute('fill-opacity', String(opacity.valueAsNumber / 100))
    value.textContent = opacity.value + '%'
    opacity.setAttribute('aria-valuetext', value.textContent)
  }
  color.oninput = fill.oninput = opacity.oninput = refresh
  refresh()
}

export function editFeature(ctx, entry, feature, { isRoute = false, existing = false, layers = [], onSave, onDelete }) {
  const region = feature.kind === 'region'
  const pin = !isRoute && !region
  const linkable = pin || region
  const what = region ? 'obszar' : pin ? 'pinezkę' : 'trasę'
  const title = (existing ? 'Edytuj ' : 'Dodaj ') + what
  const names = [...new Set(layers)].filter(Boolean).sort(compare)
  const color = feature.color || (region ? '#296269' : pin ? '#8b3e30' : '#ad4b2d')
  const d = openForm(title, `
    <label>Etykieta<input name="label" maxlength="300" autofocus value="${esc(feature.label)}"
      placeholder="${region ? 'Nazwa obszaru lub tytuł karty' : pin ? 'Nazwa miejsca lub tytuł wybranej karty' : 'Nazwa trasy'}"></label>
    <div class="atlas-style${region ? ' atlas-region-style' : ''}">
      <label>Warstwa<input name="layer" maxlength="60" list="atlas-layers" placeholder="Domyślna" value="${esc(feature.layer)}"></label>
      <datalist id="atlas-layers">${names.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
      ${pin ? `<label>Symbol<select name="symbol">
        ${Object.entries(symbols).map(([v, name]) => `<option value="${v}">${name}</option>`).join('')}
      </select></label>` : ''}
      <label>${region ? 'Obrys' : 'Kolor'}<input type="color" name="color" value="${esc(color)}"></label>
      ${region ? `<label>Wypełnienie<input type="color" name="fill" value="${esc(feature.fill || color)}"></label>` : ''}
    </div>
    ${region ? `<div class="atlas-opacity">
      <label><span>Krycie wypełnienia <b data-opacity aria-hidden="true"></b></span>
        <input type="range" min="5" max="80" step="1" name="opacity" value="${esc(feature.opacity ?? 25)}">
      </label>
      <svg viewBox="0 0 84 44" aria-label="Podgląd stylu obszaru" role="img">
        <path d="M-1 35 L24 24 L46 26 L85 8" stroke="#75543e" stroke-dasharray="4 2" fill="none"/>
        <polygon points="9,16 32,5 55,12 75,9 71,30 42,39 13,33" stroke-width="2" stroke-linejoin="round"/>
      </svg>
    </div>` : ''}
    ${linkable ? `<div class="atlas-target">
      <label>Znajdź powiązaną kartę<input type="search" name="search" placeholder="Nazwa lub alias…"></label>
      <select aria-label="Powiązana karta" name="target" size="4"></select>
      <small role="status"></small>
    </div>` : ''}
    <label><span class="row">${icon('lock-keyhole')} Notatka MG</span><textarea rows="3" name="note" maxlength="2000"></textarea></label>`, {
    onDelete: existing && onDelete,
    removeLabel: 'Usuń ' + what,
    warning: `„${feature.label}”${linkable ? ' zniknie z tej planszy. Powiązana karta pozostanie w bibliotece.' : ' zniknie wraz ze wszystkimi punktami trasy.'}`,
    onSave: {
      write: onSave,
      read(fields) {
        const target = linkable ? fields.target.value : ''
        const label = fields.label.value.trim() || (target && ctx.index.byId.get(target)?.title)
        if (!label || label.length > 300) {
          fields.label.focus()
          throw Error(label ? 'Skróć etykietę do 300 znaków.' : linkable ? 'Podaj etykietę albo wybierz kartę.' : 'Podaj nazwę trasy.')
        }
        return {
          ...feature, label, layer: fields.layer.value.trim(), color: fields.color.value,
          note: fields.note.value.trim(),
          ...(pin ? { target, symbol: fields.symbol.value } : {}),
          ...(region ? { target, fill: fields.fill.value, opacity: fields.opacity.valueAsNumber } : {}),
        }
      },
    },
  })
  const form = d.querySelector('form')
  form.elements.note.value = feature.note ?? ''
  if (pin) form.elements.symbol.value = feature.symbol || 'pin'
  if (linkable) bindTarget(form, ctx, entry, feature.target || '')
  if (region) bindRegionStyle(form)
  guardDismissal(d)
  return d
}

const distanceLabel = new Intl.NumberFormat('pl-PL', { maximumSignificantDigits: 12, useGrouping: false })

export function editScale(scale, { width = 1, onSave, onDelete }) {
  const initial = scale?.perWidth ? distanceLabel.format(scale.perWidth * width) : ''
  const d = openForm('Skala mapy', `
    <p>Wpisz rzeczywistą długość odcinka między wskazanymi punktami. Skala obejmie całą planszę.</p>
    <div class="atlas-scale-fields">
      <label>Odległość<input name="distance" inputmode="decimal" autofocus placeholder="np. 2,5" value="${esc(initial)}"></label>
      <label>Jednostka<input name="unit" maxlength="12" value="${esc(scale?.unit || 'km')}" placeholder="np. mile"></label>
    </div>
    <p class="atlas-scale-preview row" role="status">${icon('ruler')}<span></span></p>`, {
    onDelete: scale?.perWidth && onDelete,
    removeLabel: 'Usuń skalę',
    warning: 'Trasy i obszary pozostaną na planszy. Do obliczania długości i powierzchni trzeba będzie ponownie ustawić skalę.',
    onSave: {
      write: onSave,
      read({ distance, unit }) {
        const perWidth = calculate()
        if (!perWidth) {
          distance.focus()
          throw Error('Podaj odległość większą od zera.')
        }
        if (!unit.value.trim()) {
          unit.focus()
          throw Error('Podaj jednostkę odległości.')
        }
        return { ...scale, unit: unit.value.trim(), perWidth }
      },
    },
  })
  const { distance, unit } = d.querySelector('form').elements
  const preview = d.querySelector('[role=status] span')
  function calculate() {
    if (!(width > 0) || !Number.isFinite(width)) return
    const value = distance.value.trim().replace(',', '.')
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return
    const n = initial && distance.value === initial ? scale.perWidth : Number(value) / width
    if (Number.isFinite(n) && n > 0) return n
  }
  function refresh() {
    const n = calculate()
    preview.textContent = n && unit.value.trim() ? `Szerokość planszy · ${distanceLabel.format(n)} ${unit.value.trim()}` :
      'Po wpisaniu odległości i jednostki zobaczysz szerokość planszy.'
  }
  distance.oninput = unit.oninput = refresh
  refresh()
  distance.select()
  guardDismissal(d)
  return d
}
