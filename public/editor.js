import { categories, esc, icon, dialog, icons, toast, confirmAction } from './common.js'
import { fold } from './links.js'
import { confirmed,chapterOf } from './dates.js'
import { formatDay, parseDates, toDay, validDay } from './calendar-ki.js'
import { datePicker } from './calendar-picker.js'

const statuses = {
  wątek: ['aktywny', 'wstrzymany', 'zamknięty'],
  sesja: ['planowana', 'rozegrana'],
  wydarzenie: ['planowane', 'propozycja', 'rozegrane', 'potwierdzone'],
  konsekwencja: ['oczekująca', 'w toku', 'rozstrzygnięta'],
  bn: ['nieustalone', 'żyje', 'zaginiony', 'nie żyje'],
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
      else if ((item.text ??= fold([item.e.body, item.e.summary, item.e.appearance, item.e.development].join(' '))).includes(query)) groups[3].push(item.e)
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
      ${e.fromProposal ? `<p class="ke-scope">Zapisz tylko to, co się wydarzyło. Propozycja „${esc(e.fromProposal)}” pozostanie bez zmian. Nowy fakt pojawi się w historii świata.</p>` : ''}
      <div class="ke-grid">
        <div class="stack">
          <label>Tytuł<input name="title" maxlength="350" required autofocus placeholder="Nazwa wpisu"></label>
          <details class="ke-section">
            <summary>${icon('notebook-text')} Krótka karta</summary>
            <div class="stack">
              <label>Krótki opis<textarea name="summary" rows="2" placeholder="Co warto pamiętać przy stole?"></textarea></label>
              <label>Wygląd<textarea name="appearance" rows="2" placeholder="Charakterystyczne cechy i szczegóły"></textarea></label>
              <label>Rozwój<textarea name="development" rows="3" placeholder="Co zmieniło się w trakcie kampanii?"></textarea></label>
            </div>
          </details>
          <div class="ke-content">
            <div class="ke-tools">
              ${button('bold', 'bold', 'Pogrubienie (Ctrl+B)', true)}
              ${button('italic', 'italic', 'Kursywa (Ctrl+I)', true)}
              ${button('heading', 'heading-2', 'Nagłówek', true)}
              ${button('list', 'list', 'Lista', true)}
              ${button('link', 'link', 'Wstaw link')}
              ${button('image', 'image-plus', 'Dodaj ilustracje', true)}
              ${templates ? button('template', 'files', 'Wstaw szablon') : ''}
            </div>
            <textarea name="body" aria-label="Treść wpisu" rows="12" placeholder="Treść wpisu…"></textarea>
            <small class="muted">Markdown · [[Nazwa wpisu]] · Ctrl+K wstawia link w polu tekstowym</small>
          </div>
          <details class="ke-section ke-gallery">
            <summary>${icon('images')} Ilustracje <span data-image-count></span></summary>
            <div class="stack">
              <input type="file" name="images" aria-label="Pliki ilustracji" multiple hidden
                accept="image/jpeg,image/png,image/webp,image/gif">
              <button type="button" class="ke-drop">${icon('upload')} Wybierz pliki lub przeciągnij je tutaj</button>
              <small>JPG, PNG, WebP lub GIF do <span data-image-limit></span> MiB na plik. Pierwsza ilustracja jest okładką.
                Usunięcie z galerii zachowuje linki w treści.</small>
              <div role="status" data-progress></div>
              <div role="alert" data-upload-error></div>
              <div class="ke-images"></div>
            </div>
          </details>
          <details class="ke-section ke-private">
            <summary>${icon('key-round')} Wiedza graczy i sekrety MG <span data-reveal-count></span></summary>
            <div class="stack">
              <small>Wszystkie pola widzi tylko MG. Odblokowanie sekretu nie udostępnia go graczom.</small>
              <label>Potwierdzona wiedza graczy<textarea name="known" rows="3"
                placeholder="Wpisz tylko to, czego gracze już się dowiedzieli."></textarea></label>
              <label>Sekret MG<textarea name="gm" rows="3" placeholder="Informacje wyłącznie dla Ciebie"></textarea></label>
              <div class="ke-reveals"></div>
              <button type="button" data-add-reveal>${icon('plus')} Dodaj sekret z warunkiem</button>
            </div>
          </details>
          <label>Następny krok<textarea rows="2" name="next" placeholder="Co powinno się wydarzyć?"></textarea></label>
          <label>Konsekwencje<textarea rows="3" name="notes" placeholder="Co zmieniło się po decyzjach graczy?"></textarea></label>
        </div>
        <div class="stack ke-properties">
          <div class="stack">
            <label class="row"><input type="checkbox" name="locked">Zablokuj udostępnianie z tej karty</label>
            <small>Wcześniejsze kopie możesz wycofać w panelu „Gracze i dostęp”.</small>
          </div>
          <label>Rodzaj wpisu<select name="kind">${Object.entries(categories).map(([k, c]) =>
            `<option value="${k}">${c[2]}</option>`).join('')}</select></label>
          <label>Status<input name="status" list="ke-statuses" placeholder="Wybierz lub wpisz własny"></label>
          <datalist id="ke-statuses"></datalist>
          <div class="ke-status" hidden>
            <div class="row">${statuses.wydarzenie.map(s => `<button type="button" data-status="${s}">${s}</button>`).join('')}</div>
            <small>Tylko wydarzenia rozegrane i potwierdzone są faktami. Pozostałe trafiają do propozycji.</small>
          </div>
          <div class="ke-world-date">
            <label>Data w świecie<input name="date" placeholder="Data lub opis czasu"></label>
            <button type="button" data-pick-date aria-label="Wybierz dzień z kalendarza KI"
              title="Wybierz dzień z kalendarza KI" aria-haspopup="dialog">${icon('calendar-days')}</button>
          </div>
          <div class="ke-placement stack" hidden>
            <label>Pozycja na osi<select name="placement">
              <option value="date">Według daty lub rozdziału</option>
              <option value="before">Przed wybraną sceną</option>
              <option value="after">Po wybranej scenie</option>
              <option value="manual">Ręcznie według numeru</option>
            </select></label>
            <small>Użyj np. „1200 przed KI”, „ok. 2300 KI” lub „3 Czasu Zbiorów 2523”. Propozycje bez daty trafią do swojego rozdziału.</small>
            <label>Scena odniesienia<select name="target"></select></label>
            <div class="ke-dates">
              <label>Rozdział<input type="number" name="chapter" min="1" max="999" step="1" placeholder="np. 7"></label>
              <label>Rok porządkowy<input type="number" name="sortYear" min="-99999" max="99999" placeholder="opcjonalnie"></label>
            </div>
            <small>Rok porządkowy ustala miejsce przy dacie opisowej. Wpisz liczbę ujemną dla lat przed KI.</small>
            <label>Epoka<input name="era" maxlength="120" list="ke-eras" placeholder="np. Czas odbudowy"></label>
            <datalist id="ke-eras"></datalist>
            <label>Tor wydarzeń<input name="lane" maxlength="120" list="ke-lanes" placeholder="np. Polityka"></label>
            <datalist id="ke-lanes"></datalist>
            <label class="row"><input type="checkbox" name="estimated">Datowanie przybliżone</label>
            <label class="row"><input type="checkbox" name="important">Wydarzenie przełomowe</label>
          </div>
          <div class="ke-dates">
            <label><span data-order></span><input name="order" type="number" min="0" max="100000000" step="1" placeholder="—"></label>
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

function revealFields(form, initial) {
  const rows = form.querySelector('.ke-reveals')
  const add = form.querySelector('[data-add-reveal]')
  function count() {
    const n = rows.childElementCount
    form.querySelector('[data-reveal-count]').textContent = n ? `${n} / 100` : ''
    add.disabled = n >= 100
  }
  function append(item) {
    const row = document.createElement('div')
    row.className = 'ke-reveal'
    row.innerHTML = `
      <label>Warunek odblokowania<textarea data-condition rows="2" maxlength="50000"
        placeholder="Kiedy drużyna może poznać ten sekret?"></textarea></label>
      <label>Treść sekretu<textarea data-text rows="3" maxlength="50000"></textarea></label>
      <div class="row"><label><input type="checkbox"> Odblokowany</label>
        <button type="button" class="danger">Usuń sekret</button></div>`
    row.querySelector('[data-condition]').value = item.condition || ''
    row.querySelector('[data-text]').value = item.text || ''
    row.querySelector('input').checked = !!item.unlocked
    row.querySelector('button').onclick = () => { row.remove(); count() }
    rows.append(row)
    return row
  }
  initial.forEach(append)
  count()
  add.onclick = () => {
    const row = append({})
    count()
    row.querySelector('[data-condition]').focus()
  }
  return () => Array.from(rows.children, row => ({
    text: row.querySelector('[data-text]').value,
    condition: row.querySelector('[data-condition]').value,
    unlocked: row.querySelector('input').checked,
  }))
}

function gallery(form, { images = [], markers = [], mapRoutes = [], mapScales = [] }, upload) {
  const box = form.querySelector('.ke-gallery')
  const rows = box.querySelector('.ke-images')
  const files = box.querySelector('input')
  const drop = box.querySelector('.ke-drop')
  const progress = box.querySelector('[data-progress]')
  const body = form.elements.namedItem('body')
  const save = form.querySelector('[type=submit]')
  const dialog = form.closest('dialog')
  const limit = 50
  let busy = false
  function count() {
    form.querySelector('[data-image-count]').textContent = rows.childElementCount ? `${rows.childElementCount} / ${limit}` : ''
    drop.disabled = busy || rows.childElementCount >= limit
    save.disabled = busy
  }
  function append(item) {
    const row = document.createElement('div')
    const url = '/api/image?file=' + encodeURIComponent(item.file)
    row.dataset.file = item.file
    row.className = 'ke-image'
    row.innerHTML = `<div><img src="${url}" alt="" loading="lazy"><small>Okładka</small></div>
      <div>
        <label>Podpis<input maxlength="1024" placeholder="Co przedstawia ilustracja?"></label>
        <div class="row">
          <button type="button" data-insert>Wstaw w treści</button>
          <button type="button" data-cover>Ustaw jako okładkę</button>
          <button type="button" class="danger" data-remove>Usuń z galerii</button>
        </div>
      </div>`
    const caption = row.querySelector('input')
    caption.value = item.caption || ''
    row.querySelector('[data-insert]').onclick = () => {
      const alt = caption.value.replace(/[\\[\]|]/g, c => '\\' + c)
      const at = body.selectionEnd
      body.setRangeText(`![${alt}](${url})`, at, at, 'end')
      body.focus()
    }
    row.querySelector('[data-cover]').onclick = () => rows.prepend(row)
    row.querySelector('[data-remove]').onclick = () => {
      const remove = () => { row.remove(); count() }
      if ([...rows.children].some(r => r !== row && r.dataset.file === item.file)) return remove()
      const onBoard = feature => feature.file === item.file
      const pins = markers.filter(onBoard).length
      const paths = mapRoutes.filter(onBoard)
      const regions = paths.filter(path => path.kind === 'region').length
      const routes = paths.length - regions
      const plural = new Intl.PluralRules('pl')
      const losses = [
        pins && pins + ' ' + {one: 'pinezkę', few: 'pinezki', many: 'pinezek'}[plural.select(pins)],
        routes && routes + ' ' + {one: 'trasę', few: 'trasy', many: 'tras'}[plural.select(routes)],
        regions && regions + ' ' + {one: 'obszar', few: 'obszary', many: 'obszarów'}[plural.select(regions)],
        mapScales.some(onBoard) && 'skalę'
      ].filter(Boolean)
      if (!losses.length) return remove()
      const affected = new Intl.ListFormat('pl').format(losses)
      confirmAction('Usunąć planszę z atlasu?',
        `Zapisując kartę, usuniesz też ${affected} z tej planszy.${pins || regions ? ' Powiązane karty pozostaną w bazie.' : ''}`,
        'Usuń ilustrację', remove)
    }
    rows.append(row)
  }
  images.forEach(append)
  count()
  async function add(list) {
    if (!list.length || busy) return
    box.open = true
    const errors = []
    const error = box.querySelector('[data-upload-error]')
    error.textContent = ''
    busy = true
    count()
    try {
      for (const [i, file] of list.entries()) {
        if (!dialog.open) break
        if (rows.childElementCount >= limit) {
          errors.push('W galerii może być maksymalnie 50 ilustracji.')
          break
        }
        progress.textContent = `Dodawanie ilustracji ${i + 1} z ${list.length}…`
        try {
          const valid = file.type ? /^image\/(jpeg|png|webp|gif)$/i.test(file.type) : /\.(jpe?g|png|webp|gif)$/i.test(file.name)
          if (!valid) throw new Error('Wybierz JPG, PNG, WebP lub GIF.')
          const map = form.elements.kind.value === 'mapa'
          const maxMiB = map ? 16 : 8
          if (file.size > maxMiB * 1024 * 1024) throw new Error('Plik przekracza ' + maxMiB + ' MiB.')
          const name = await upload(file, { map })
          if (dialog.open) append({ file: name })
        } catch (err) {
          errors.push(file.name + ' · ' + (err.message || 'Nie udało się dodać ilustracji.'))
        }
      }
    } finally {
      busy = false
      count()
      progress.textContent = ''
      error.textContent = errors.join('\n')
    }
  }
  drop.onclick = () => files.click()
  files.onchange = () => { add(Array.from(files.files)); files.value = '' }
  form.ondragover = event => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    form.classList.add('ke-drag')
    event.dataTransfer.dropEffect = busy ? 'none' : 'copy'
  }
  form.ondragleave = event => {
    if (!form.contains(event.relatedTarget)) form.classList.remove('ke-drag')
  }
  form.ondrop = event => {
    form.classList.remove('ke-drag')
    if (!event.dataTransfer?.files.length) return
    event.preventDefault()
    add(Array.from(event.dataTransfer.files))
  }
  return {
    busy: () => busy,
    pick() { box.open = true; drop.focus(); drop.click() },
    read: () => Array.from(rows.children, row => ({ file: row.dataset.file, caption: row.querySelector('input').value })),
  }
}

function scenePlacement(form, e, entries) {
  const panel = form.querySelector('.ke-placement')
  const options = form.querySelector('.ke-status')
  const { placement, target, order, kind, date, status } = form.elements
  const scenes = entries.filter(item => item.kind === 'wydarzenie' && item.order)
    .sort((a, b) => a.order - b.order || compare(a.title, b.title))
  const isFact = () => confirmed({ kind: 'wydarzenie', status: status.value })
  for(const key of ['era','lane']){
    const values=[...new Set(entries.filter(x=>x.kind==='wydarzenie').map(x=>x[key]).filter(Boolean))]
    form.querySelector('#ke-'+key+'s').innerHTML=values.sort(compare).map(v=>`<option value="${esc(v)}"></option>`).join('')
  }
  const {chapter,sortYear,era,lane,estimated,important}=form.elements
  const fields={chapter,sortYear,era,lane,estimated,important}
  const before={chapter:chapterOf(e),sortYear:e.sortYear??null,era:e.era||'',lane:e.lane||'',estimated:!!e.estimated,important:!!e.important}
  for(const [key,f] of Object.entries(fields)){
    if(f.type==='checkbox')f.checked=before[key]
    else f.value=key==='chapter'&&!before[key]?'':before[key]??''
  }
  const read=()=>({chapter:Number(chapter.value)||0,sortYear:sortYear.value?Number(sortYear.value):null,era:era.value.trim(),lane:lane.value.trim(),estimated:estimated.checked,important:important.checked})
  const original = e.placement || { mode: e.id && e.kind === 'wydarzenie' ? 'manual' : 'date' }
  placement.value = original.mode
  const relative = () => ['before', 'after'].includes(placement.value)
  let group
  function listTargets() {
    const previous = group === undefined ? original.target : target.value
    group = isFact()
    const matches = scenes.filter(item => confirmed(item) === group)
    target.innerHTML = '<option value="">Wybierz scenę</option>' + matches.map(item =>
      `<option value="${esc(item.id)}">${esc(item.order)} · ${esc(item.title)}</option>`).join('')
    if (matches.some(item => item.id === previous)) target.value = previous
    for (const option of placement.options) {
      if (['before', 'after'].includes(option.value)) option.disabled = !matches.length
    }
    if (!matches.length && relative()) placement.value = 'date'
  }
  function refresh() {
    const event = kind.value === 'wydarzenie'
    options.hidden = panel.hidden = !event
    for(const f of Object.values(fields))f.disabled=!event
    if (event) {
      if (group !== isFact()) {
        if(group!==undefined&&placement.value==='manual'&&order.value===String(e.order||''))placement.value='date'
        listTargets()
      }
      for (const button of options.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', button.dataset.status === status.value.trim().toLowerCase())
      }
    }
    panel.querySelector('small').hidden = placement.value !== 'date'
    target.closest('label').hidden = !relative()
    target.required = event && relative()
    order.closest('label').hidden = order.disabled = event && placement.value !== 'manual'
  }
  placement.onchange = refresh
  chapter.oninput=()=>{
    if(!isFact()&&chapter.value&&placement.value==='manual'&&order.value===String(e.order||'')){
      placement.value='date'
      refresh()
    }
  }
  options.onclick = event => {
    const button = event.target.closest('[data-status]')
    if (!button) return
    status.value = button.dataset.status
    status.dispatchEvent(new window.Event('input', { bubbles: true }))
  }
  const changed = () => kind.value === 'wydarzenie' && (
    placement.value !== original.mode || (relative() && target.value !== (original.target || '')) ||
    Object.entries(read()).some(([k,v])=>before[k]!==v)
  )
  function patch(data) {
    if (kind.value !== 'wydarzenie') return
    for(const [k,v] of Object.entries(read()))if(before[k]!==v||(!e.id&&v!=null&&v!==''&&v!==0))data[k]=v
    if (order.disabled) delete data.order
    if (!e.id || e.kind !== 'wydarzenie' || changed() || 'order' in data ||
        (placement.value === 'date' && date.value !== (e.date || ''))) {
      data.placement = { mode: placement.value, target: relative() ? target.value : '' }
    }
  }
  return { refresh, changed, patch }
}

export function editor(e, ctx) {
  const entries = ctx.entries.filter(item => !item.deleted && item.id !== e.id)
  const templates = entries.filter(item => item.kind === 'szablon' && item.body)
  const d = dialog(e.id ? 'Edycja wpisu' : 'Nowy wpis', markup(ctx.scope, e, templates.length))
  d.classList.add('ke-dialog')
  const form = d.querySelector('form')
  const field = key => form.elements.namedItem(key)
  const error = form.querySelector('.ke-footer [role=alert]')
  const body = field('body')
  const related = new Set(e.related || [])
  const meta = e.meta || {}
  const lock=field('locked')
  lock.checked=meta.tylko_mg===true
  const lockChanged=()=>lock.checked!==(meta.tylko_mg===true)
  // Pola przeniesione z YAML do formularza mają jedno źródło edycji.
  const managed = {
    typ: 'kind', aliases: 'aliases', tags: 'tags', tagi: 'tags', status: 'status',
    nastepny_krok: 'next', data_realna: 'realDate', data_swiata: 'date',
  }
  if (e.kind === 'sesja') managed.nr = 'order'
  const extra = Object.fromEntries(Object.entries(meta).filter(([k]) => k!=='tylko_mg' && !Object.hasOwn(managed, k)))
  const initial = {}
  const values = {
    title: e.title, kind: e.kind, status: e.status || (!e.id && statuses[e.kind]?.[0]) || '',
    body: e.body, next: e.next, notes: e.notes, date: e.date, realDate: e.realDate ?? meta.data_realna,
    summary: e.summary, appearance: e.appearance, development: e.development, known: e.known, gm: e.gm,
    order: e.order || '', aliases: e.aliases?.join('\n'), tags: e.tags?.join('\n'), meta: JSON.stringify(extra, null, 2),
  }
  for (const [k, value] of Object.entries(values)) {
    field(k).value = value ?? ''
    // Przeglądarka normalizuje końce linii. Zapisujemy tylko pola faktycznie zmienione.
    initial[k] = field(k).value
  }

  const placement = scenePlacement(form, e, entries)
  const reveals = revealFields(form, e.reveals || [])
  const images = gallery(form, e, ctx.upload)
  const oldReveals = JSON.stringify(reveals())
  const oldImages = JSON.stringify(images.read())
  let automatic = !e.id && !e.status
  function refreshKind() {
    const kind = field('kind').value
    form.querySelector('[data-image-limit]').textContent = kind === 'mapa' ? '16' : '8'
    const options = statuses[kind] || []
    if (automatic) field('status').value = options[0] || ''
    form.querySelector('datalist').innerHTML = options.map(v => `<option value="${v}"></option>`).join('')
    form.querySelector('[data-order]').textContent = kind === 'sesja' ? 'Numer sesji' : 'Kolejność sceny'
    placement.refresh()
  }
  refreshKind()
  field('kind').onchange = refreshKind
  field('status').oninput = () => { automatic = false; placement.refresh() }

  form.querySelector('[data-pick-date]').onclick = () => {
    const date = field('date')
    const original = parseDates({ date: date.value })
    let start = original?.start
    if (start == null && validDay(ctx.calendarDay)) start = ctx.calendarDay
    if (start == null) {
      const latest = entries.filter(item => item.kind === 'sesja' && confirmed(item))
        .sort((a, b) => (b.order || 0) - (a.order || 0))[0]
      start = parseDates(latest)?.end ?? toDay(2512, 1, 1)
    }
    const picker = datePicker(start, n => {
      if (original?.start === n) return
      date.value = formatDay(n)
      date.dispatchEvent(new window.Event('input', { bubbles: true }))
      date.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    if (date.value && date.value !== formatDay(original?.start)) {
      const notice = document.createElement('p')
      notice.className = 'muted'
      notice.textContent = 'Wybór innego dnia zastąpi cały zapis daty „' + date.value + '”.'
      picker.querySelector('.ki-fields').after(notice)
    }
  }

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
    if (action === 'image') return images.pick()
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
  const hasDraft = !e.id && (!!e.images?.length || [e.title, e.summary, e.appearance, e.body].some(value => value?.trim()))
  const dirty = () => hasDraft || lockChanged() || linksChanged() || Object.keys(values).some(changed)
    || placement.changed() || images.busy() || JSON.stringify(images.read()) !== oldImages || JSON.stringify(reveals()) !== oldReveals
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
    else if (key === 'k' && event.target.matches('textarea:not([name=meta])')) link(event.target)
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
    placement.patch(data)
    const secrets = reveals()
    const photos = images.read()
    if (!e.id || JSON.stringify(secrets) !== oldReveals) data.reveals = secrets
    if (!e.id || JSON.stringify(photos) !== oldImages) data.images = photos
    if (changed('meta') || lockChanged() || !e.id || Object.entries(managed).some(([k, name]) => Object.hasOwn(meta, k) && changed(name))) {
      let updated
      try { updated = JSON.parse(field('meta').value) } catch {}
      if (!updated || typeof updated !== 'object' || Array.isArray(updated)
          || Object.keys(updated).some(k => k==='tylko_mg'||Object.hasOwn(managed, k))) {
        field('meta').closest('details').open = true
        field('meta').focus()
        throw new Error('Podaj obiekt JSON bez pól edytowanych powyżej.')
      }
      for (const [k, name] of Object.entries(managed)) {
        if (Object.hasOwn(meta, k)) updated[k] = changed(name) ? data[name] : meta[k]
      }
      if (lock.checked || lockChanged()) updated.tylko_mg=lock.checked
      else if (Object.hasOwn(meta,'tylko_mg')) updated.tylko_mg=meta.tylko_mg
      data.meta = updated
    }
    return data
  }
  form.onsubmit = async event => {
    event.preventDefault()
    if (saving || images.busy()) return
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
