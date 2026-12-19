import { categories, dialog, icon } from './common.js'

const kinds = ['notatka', 'bn', 'bg', 'lokacja', 'przedmiot', 'frakcja']

export function quickNote({ scope, upload, create, submit }) {
  const world = scope === 'world'
  const d = dialog('Szybka notatka', `<form class="stack quick-form" autocomplete="off">
    <p class="row muted">${icon(world ? 'globe' : 'book-open')}
      ${world ? 'Wspólny świat' : 'Bieżąca kampania'} · tylko MG</p>
    <label>Tytuł<input name="title" maxlength="350" required autofocus placeholder="Nazwa wpisu"></label>
    <label>Rodzaj<select name="kind">
      ${kinds.map(k => `<option value="${k}">${categories[k][2]}</option>`).join('')}
    </select></label>
    <label>Krótki opis<textarea name="summary" rows="3" placeholder="Co warto zapamiętać? Możesz dodać [[link do wpisu]]."></textarea></label>
    <details class="ke-section panel">
      <summary>${icon('image')} Wygląd i ilustracja <span data-image-state></span></summary>
      <div class="stack">
        <label>Wygląd<textarea name="appearance" rows="2" placeholder="Cechy rozpoznawcze"></textarea></label>
        <label>Ilustracja<input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif"></label>
        <small>JPG, PNG, GIF lub WebP do 8 MiB</small>
        <button type="button" class="bare" data-clear hidden>${icon('x')} Usuń ilustrację</button>
      </div>
    </details>
    <p role="alert" class="error"></p>
    <div class="ke-dates">
      <button type="button" data-full>${icon('notebook-pen')} Pełny edytor</button>
      <button type="submit" class="primary" title="Zapisz (Ctrl+S lub Ctrl+Enter)">
        ${icon('check')} <span aria-live="polite">Zapisz</span>
      </button>
    </div>
  </form>`)
  d.classList.add('quick-dialog')
  const form = d.querySelector('form')
  const { title, kind, summary, appearance, image } = form.elements
  const error = form.querySelector('[role=alert]')
  const label = form.querySelector('[type=submit] span')
  const close = d.querySelector('[data-close]')
  const clear = form.querySelector('[data-clear]')
  let busy = false
  let uploaded = ''

  image.onchange = () => {
    uploaded = ''
    clear.hidden = !image.files.length
    form.querySelector('[data-image-state]').textContent = image.files.length ? '1 obraz' : ''
    error.textContent = ''
  }
  clear.onclick = () => {
    image.value = ''
    image.onchange()
    image.focus()
  }
  const dirty = () => Boolean(title.value || summary.value || appearance.value || image.files.length || kind.value !== 'notatka')
  function cancel() {
    if (busy) return
    if (!dirty()) return d.close()
    const check = dialog('Odrzucić notatkę?', `<p>Notatka nie została jeszcze zapisana.</p>
      <div class="row end"><button data-back>Wróć do edycji</button><button class="danger" data-discard>Odrzuć</button></div>`)
    check.querySelector('[data-back]').onclick = () => check.close()
    check.querySelector('[data-discard]').onclick = () => { check.close(); d.close() }
  }
  close.onclick = cancel
  d.oncancel = event => { event.preventDefault(); cancel() }
  const warn = event => { if (d.open && dirty()) event.preventDefault() }
  window.addEventListener('beforeunload', warn)
  d.addEventListener('close', () => window.removeEventListener('beforeunload', warn))

  async function finish(full) {
    if (busy) return
    error.textContent = ''
    if (!full && !title.value.trim()) {
      error.textContent = 'Wpisz tytuł notatki.'
      title.focus()
      return
    }
    busy = form.inert = close.disabled = true
    try {
      const file = image.files[0]
      if (file && !uploaded) {
        label.textContent = 'Dodaję obraz…'
        uploaded = await upload(file)
        if (!uploaded) throw new Error('Nie udało się dodać ilustracji.')
      }
      const patch = {
        title: title.value.trim(), kind: kind.value, summary: summary.value.trim(),
        appearance: appearance.value.trim(), images: uploaded ? [{ file: uploaded, caption: '' }] : []
      }
      if (full) await create(patch.kind, patch)
      else {
        label.textContent = 'Zapisuję…'
        await submit(patch)
      }
      d.close()
    } catch (err) {
      error.textContent = err.message || 'Nie udało się zapisać notatki. Spróbuj ponownie.'
    } finally {
      busy = form.inert = close.disabled = false
      label.textContent = 'Zapisz'
    }
  }
  form.querySelector('[data-full]').onclick = () => finish(true)
  form.onsubmit = event => { event.preventDefault(); return finish(false) }
  d.onkeydown = event => {
    if (event.isComposing || !(event.ctrlKey || event.metaKey)) return
    if (!['s', 'enter'].includes(event.key.toLowerCase())) return
    event.preventDefault()
    event.stopPropagation()
    if (!busy && !event.repeat) form.requestSubmit()
  }
  return d
}
