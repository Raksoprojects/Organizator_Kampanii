import { categories, esc, icon, dialog, icons, toast } from './common.js'
import { fold } from './links.js'

const statuses = {
  wątek: ['aktywny', 'wstrzymany', 'zamknięty'],
  sesja: ['planowana', 'rozegrana'],
  wydarzenie: ['planowane', 'rozegrane', 'odwołane'],
  konsekwencja: ['oczekująca', 'w toku', 'rozstrzygnięta'],
}
const compare = new Intl.Collator('pl', { numeric: true }).compare
const button = (action, symbol, label, compact = false) =>
  `<button type="button" data-tool="${action}" title="${label}" aria-label="${label}">${icon(symbol)}${compact ? '' : label}</button>`

function choose(title, entries, accept, preferredKind) {
  const d = dialog(title, `
    <input autofocus type="search" aria-label="Szukaj wpisu" placeholder="Tytuł, alias, tag lub fragment tekstu">
    <p role="alert"></p>
    <div class="ke-results"></div>`)
  d.classList.add('ke-picker')
  const search = d.querySelector('input')
  const results = d.querySelector('.ke-results')
  const message = d.querySelector('[role=alert]')
  const items = entries.map(e => ({
    e, name: fold(e.title), fields: fold([...(e.aliases || []), ...(e.tags || []), e.path].join(' ')),
    priority: preferredKind && e.meta?.typ === preferredKind ? 1 : 0,
  })).sort((a, b) => b.priority - a.priority || compare(a.e.title, b.e.title))

  function render() {
    const query = fold(search.value.trim())
    const groups = [[], [], [], []]
    for (const item of items) {
      if (item.name.startsWith(query)) groups[0].push(item.e)
      else if (item.name.includes(query)) groups[1].push(item.e)
      else if (item.fields.includes(query)) groups[2].push(item.e)
      else if ((item.text ??= fold(item.e.body)).includes(query)) groups[3].push(item.e)
    }
    const matches = groups.flat()
    message.textContent = matches.length ? '' : 'Brak pasujących wpisów.'
    results.innerHTML = matches.slice(0, 60).map((e, i) => `
      <button type="button" data-choice="${i}">${icon(categories[e.kind][1])}
        <span>${esc(e.title)}<small>${esc(e.path || categories[e.kind][2])}</small></span>
      </button>`).join('') + (matches.length > 60 ? '<p class="muted">Zawęź wyszukiwanie, aby zobaczyć dalsze wyniki.</p>' : '')
    results.scrollTop = 0
    results.onclick = event => {
      const selected = event.target.closest('button')
      if (!selected) return
      const error = accept(matches[selected.dataset.choice])
      if (error) message.textContent = error
      else d.close()
    }
    icons()
  }
  search.oninput = render
  d.onkeydown = event => {
    if (event.isComposing) return
    if (event.target === search && event.key === 'Enter') results.querySelector('button')?.click()
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
    const choices = [search, ...results.querySelectorAll('button')]
    const i = choices.indexOf(event.target)
    if (i < 0) return
    event.preventDefault()
    choices[i + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }
  render()
}

function markup(scope, e, templates) {
  const info = scope === 'world'
    ? 'Wspólny świat · Zmiany będą widoczne w kampaniach korzystających z tej wersji.'
    : e.scope === 'world' ? 'Zapis utworzy wersję tylko dla tej kampanii. Wpis świata pozostanie bez zmian.'
      : 'Tylko w tej kampanii'
  return `<form class="ke-form" autocomplete="off">
    <div class="ke-scroll">
      <p class="ke-scope">${icon(scope === 'world' ? 'globe' : 'book-open')}${info}</p>
      <div class="ke-grid">
        <div class="stack">
          <label>Tytuł<input name="title" maxlength="350" required autofocus placeholder="Nazwa wpisu"></label>
          <div class="ke-content">
            <div class="ke-tools">
              ${button('bold', 'bold', 'Pogrubienie (Ctrl+B)', true)}
              ${button('italic', 'italic', 'Kursywa (Ctrl+I)', true)}
              ${button('heading', 'heading-2', 'Nagłówek', true)}
              ${button('list', 'list', 'Lista', true)}
              ${button('link', 'link', 'Wstaw link')}
              ${templates ? button('template', 'files', 'Wstaw szablon') : ''}
            </div>
            <textarea name="body" aria-label="Treść wpisu" rows="12" placeholder="Treść wpisu…"></textarea>
            <small class="muted">Markdown · [[Nazwa wpisu]] · Ctrl+K wstawia link w polu tekstowym</small>
          </div>
          <label>Następny krok<textarea rows="2" name="next" placeholder="Co powinno się wydarzyć?"></textarea></label>
          <label>Konsekwencje<textarea rows="3" name="notes" placeholder="Co zmieniło się po decyzjach graczy?"></textarea></label>
        </div>
        <div class="stack ke-properties">
          <label>Rodzaj wpisu<select name="kind">${Object.entries(categories).map(([k, c]) =>
            `<option value="${k}">${c[2]}</option>`).join('')}</select></label>
          <label>Status<input name="status" list="ke-statuses" placeholder="Wybierz lub wpisz własny"></label>
          <datalist id="ke-statuses"></datalist>
          <label>Data w świecie<input name="date" placeholder="Data lub opis czasu"></label>
          <div class="ke-dates">
            <label><span data-order></span><input name="order" type="number" step="any" placeholder="—"></label>
            <label>Data sesji<input name="realDate" placeholder="RRRR-MM-DD"></label>
          </div>
          <div class="ke-relations">
            <div class="ke-chips"></div>
            ${button('related', 'network', 'Dodaj powiązanie')}
            <small class="muted">Łączy wpisy na grafie bez dodawania linku w treści.</small>
          </div>
          <label>Aliasy<textarea rows="2" name="aliases" placeholder="Każdy alias w osobnym wierszu"></textarea></label>
          <label>Tagi<textarea rows="2" name="tags" placeholder="Każdy tag w osobnym wierszu"></textarea></label>
          <details>
            <summary>Dodatkowe metadane (JSON)</summary>
            <textarea name="meta" aria-label="Dodatkowe metadane JSON" rows="12" spellcheck="false"></textarea>
          </details>
        </div>
      </div>
    </div>
    <div class="ke-footer row">
      <div role="alert"></div>
      <button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary" title="Zapisz (Ctrl+S)">${icon('check')} Zapisz</button>
    </div>
  </form>`
}

export function editor(e, ctx) {
  const entries = ctx.entries.filter(item => !item.deleted && item.id !== e.id)
  const templates = entries.filter(item => item.kind === 'szablon' && item.body)
  const d = dialog(e.id ? 'Edycja wpisu' : 'Nowy wpis', markup(ctx.scope, e, templates.length))
  d.classList.add('ke-dialog')
  const form = d.querySelector('form')
  const field = key => form.elements.namedItem(key)
  const error = form.querySelector('[role=alert]')
  const body = field('body')
  const related = new Set(e.related || [])
  const meta = e.meta || {}
  // Pola przeniesione z YAML do formularza mają jedno źródło edycji.
  const managed = {
    typ: 'kind', aliases: 'aliases', tags: 'tags', tagi: 'tags', status: 'status',
    nastepny_krok: 'next', data_realna: 'realDate', data_swiata: 'date',
  }
  if (e.kind === 'sesja') managed.nr = 'order'
  const extra = Object.fromEntries(Object.entries(meta).filter(([k]) => !Object.hasOwn(managed, k)))
  const initial = {}
  const values = {
    title: e.title, kind: e.kind, status: e.status || (!e.id && statuses[e.kind]?.[0]) || '',
    body: e.body, next: e.next, notes: e.notes, date: e.date, realDate: e.realDate ?? meta.data_realna,
    order: e.order || '', aliases: e.aliases?.join('\n'), tags: e.tags?.join('\n'), meta: JSON.stringify(extra, null, 2),
  }
  for (const [k, value] of Object.entries(values)) {
    field(k).value = value ?? ''
    // Przeglądarka normalizuje końce linii. Zapisujemy tylko pola faktycznie zmienione.
    initial[k] = field(k).value
  }

  let automatic = !e.id && !e.status
  function refreshKind() {
    const kind = field('kind').value
    const options = statuses[kind] || []
    if (automatic) field('status').value = options[0] || ''
    form.querySelector('datalist').innerHTML = options.map(v => `<option value="${v}"></option>`).join('')
    form.querySelector('[data-order]').textContent = kind === 'sesja' ? 'Numer sesji' : 'Kolejność sceny'
  }
  refreshKind()
  field('kind').onchange = refreshKind
  field('status').oninput = () => { automatic = false }

  const chips = form.querySelector('.ke-chips')
  function showRelated() {
    chips.innerHTML = [...related].map(id => {
      const name = ctx.index.byId.get(id)?.title || 'Niedostępny wpis'
      return `<button type="button" data-unlink="${esc(id)}" aria-label="Usuń powiązanie z ${esc(name)}">
        ${esc(name)}${icon('x')}</button>`
    }).join('')
    icons()
  }
  showRelated()
  chips.onclick = event => {
    const b = event.target.closest('[data-unlink]')
    if (!b) return
    related.delete(b.dataset.unlink)
    showRelated()
  }

  function link(target) {
    choose('Wstaw link do wpisu', entries, item => {
      const name = [item.title, item.path, ...(item.aliases || [])].find(s =>
        s && !/[#|\[\]\n]/.test(s) && ctx.index.resolve(s, e.id)?.id === item.id)
      if (!name) return 'Nie można jednoznacznie wskazać tego wpisu. Dodaj powiązanie zamiast linku.'
      const label = target.value.slice(target.selectionStart, target.selectionEnd)
      if (/[\[\]|\n]/.test(label)) return 'Zaznacz krótki tekst bez nawiasów i znaku | albo ustaw sam kursor.'
      const currentLine = target.value.slice(target.value.lastIndexOf('\n', target.selectionStart - 1) + 1, target.selectionStart)
      const separator = currentLine.trimStart().startsWith('|') ? '\\|' : '|'
      target.setRangeText(`[[${name}${label ? separator + label : ''}]]`, target.selectionStart, target.selectionEnd, 'end')
      queueMicrotask(() => target.focus())
    })
  }
  function tool(action) {
    if (action === 'related') {
      choose('Dodaj powiązanie', entries.filter(item => !related.has(item.id)), item => {
        related.add(item.id)
        showRelated()
      })
      return
    }
    if (action === 'template') {
      choose('Wstaw treść szablonu', templates, item => {
        const text = item.body.replace(/^# <% tp\.file\.title %>\r?\n/, '')
          .replaceAll('<% tp.file.title %>', () => field('title').value || '…')
        const at = body.selectionEnd
        body.setRangeText((at ? '\n\n' : '') + text + (at < body.value.length ? '\n\n' : ''), at, at, 'end')
        queueMicrotask(() => body.focus())
      }, field('kind').value)
      return
    }
    if (action === 'link') return link(body)
    const start = body.selectionStart
    const end = body.selectionEnd
    const prefix = { bold: '**', italic: '*', heading: '## ', list: '- ' }[action]
    const suffix = ['bold', 'italic'].includes(action) ? prefix : ''
    const between = body.value.slice(start, end)
    const left = suffix || !start ? start : body.value.lastIndexOf('\n', start - 1) + 1
    const content = suffix ? between : body.value.slice(left, end).replaceAll('\n', '\n' + prefix)
    body.setRangeText(prefix + content + suffix, left, end, 'end')
    body.focus()
    if (suffix) body.setSelectionRange(start + prefix.length, end + prefix.length)
  }
  for (const b of form.querySelectorAll('[data-tool]')) b.onclick = () => tool(b.dataset.tool)

  const changed = key => field(key).value !== initial[key]
  const linksChanged = () => related.size !== (e.related || []).length || (e.related || []).some(id => !related.has(id))
  const dirty = () => (!e.id && !!e.body?.trim()) || linksChanged() || Object.keys(values).some(changed)
  let saving = false
  function cancel() {
    if (saving) return
    if (!dirty()) return d.close()
    const check = dialog('Odrzucić zmiany?', `<p>Masz niezapisane zmiany.</p>
      <div class="row end"><button data-back>Wróć do edycji</button><button class="danger" data-discard>Odrzuć</button></div>`)
    check.querySelector('[data-back]').onclick = () => check.close()
    check.querySelector('[data-discard]').onclick = () => { check.close(); d.close() }
  }
  d.querySelector('[data-close]').onclick = cancel
  form.querySelector('[data-cancel]').onclick = cancel
  d.oncancel = event => { event.preventDefault(); cancel() }
  const warn = event => { if (d.open && dirty()) event.preventDefault() }
  window.addEventListener('beforeunload', warn)
  d.addEventListener('close', () => window.removeEventListener('beforeunload', warn))
  d.onkeydown = event => {
    if (!(event.ctrlKey || event.metaKey) || event.isComposing) return
    const key = event.key.toLowerCase()
    if (key === 's') form.requestSubmit()
    else if (event.target === body && ['b', 'i'].includes(key)) tool(key === 'b' ? 'bold' : 'italic')
    else if (key === 'k' && [body, field('next'), field('notes')].includes(event.target)) link(event.target)
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  function patch() {
    const data = {}
    for (const key of Object.keys(values)) {
      if (key === 'meta' || (e.id && !changed(key))) continue
      const raw = field(key).value
      if (key === 'order') data.order = Number(raw)
      else if (['aliases', 'tags'].includes(key)) data[key] = raw.split('\n').map(s => s.trim()).filter(Boolean)
      else data[key] = raw
    }
    if (!e.id || linksChanged()) data.related = [...related]
    if (changed('meta') || !e.id || Object.entries(managed).some(([k, name]) => Object.hasOwn(meta, k) && changed(name))) {
      let updated
      try { updated = JSON.parse(field('meta').value) } catch {}
      if (!updated || typeof updated !== 'object' || Array.isArray(updated)
          || Object.keys(updated).some(k => Object.hasOwn(managed, k))) {
        form.querySelector('details').open = true
        field('meta').focus()
        throw new Error('Podaj obiekt JSON bez pól edytowanych powyżej.')
      }
      for (const [k, name] of Object.entries(managed)) {
        if (Object.hasOwn(meta, k)) updated[k] = changed(name) ? data[name] : meta[k]
      }
      data.meta = updated
    }
    return data
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (saving) return
    error.textContent = ''
    try {
      const changes = patch()
      saving = true
      form.inert = true
      await ctx.save(changes)
      d.close()
      toast('Zapisano wpis')
    } catch (err) {
      error.textContent = err.message || 'Nie udało się zapisać wpisu.'
    } finally {
      saving = false
      form.inert = false
    }
  }
  return d
}
