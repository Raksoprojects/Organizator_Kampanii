import { confirmAction, dialog, esc, icon } from './common.js'
import { dateFields, bindDateFields } from './calendar-picker.js'

export function reminderForm(initial, onSave) {
  let id = initial.id
  const editing = Boolean(id)
  const d = dialog(editing ? 'Edytuj przypomnienie' : 'Nowe przypomnienie', `<form class="stack" autocomplete="off">
    <label>Tytuł
      <input name="title" maxlength="140" required autofocus value="${esc(initial.title)}">
    </label>
    ${dateFields(initial.day)}
    <div class="ki-repeat">
      <label>Powtarzanie
        <select name="repeat">
          <option value="once">Jednorazowo</option>
          <option value="yearly">Co roku</option>
          <option value="interval">Co ustaloną liczbę dni</option>
        </select>
      </label>
      <label hidden>Odstęp (1–4000 dni)
        <input type="number" inputmode="numeric" name="interval" min="1" max="4000" step="1" required disabled>
      </label>
    </div>
    <label>Treść (opcjonalnie)
      <textarea name="text" rows="4" maxlength="2000"></textarea>
    </label>
    <p class="error" role="alert"></p>
    <div class="row end">
      ${editing ? `<button type="button" class="danger" data-remove-reminder>${icon('trash-2')} Usuń</button>` : ''}
      <button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary">${icon('check')} <span aria-live="polite">Zapisz</span></button>
    </div>
  </form>`)
  d.classList.add('ki-reminder-form')
  const form = d.querySelector('form')
  const readDay = bindDateFields(form, initial.day)
  const { title, text, repeat, interval } = form.elements
  const error = form.querySelector('[role=alert]')
  const submit = form.querySelector('[type=submit]')
  const label = submit.querySelector('span')
  const cancel = form.querySelector('[data-cancel]')
  const remove = form.querySelector('[data-remove-reminder]')
  const close = d.querySelector('[data-close]')
  text.value = initial.text ?? ''
  repeat.value = initial.repeat ?? 'once'
  interval.value = initial.interval ?? 1
  repeat.oninput = repeat.onchange = () => {
    interval.closest('label').hidden = interval.disabled = repeat.value !== 'interval'
  }
  repeat.onchange()

  function readReminder() {
    const name = title.value.trim()
    if (!name) {
      title.focus()
      throw new Error('Podaj tytuł przypomnienia.')
    }
    id ??= crypto.randomUUID()
    const next = { id, title: name, text: text.value, day: readDay(), repeat: repeat.value }
    if (next.repeat === 'interval') {
      const days = interval.valueAsNumber
      if (!Number.isInteger(days) || days < 1 || days > 4000) throw new Error('Podaj odstęp od 1 do 4000 dni.')
      next.interval = days
    }
    return next
  }

  function busy(value) {
    form.inert = close.disabled = cancel.disabled = submit.disabled = value
    if (remove) remove.disabled = value
  }
  async function save(deleting = false) {
    if (submit.disabled) return
    error.textContent = ''
    try {
      const next = deleting ? null : readReminder()
      label.textContent = deleting ? 'Usuwam…' : 'Zapisuję…'
      busy(true)
      await onSave(next)
      d.close()
    } catch (err) {
      busy(false)
      label.textContent = 'Zapisz'
      error.textContent = err.message || 'Nie udało się zapisać zmian.'
    }
  }
  form.onsubmit = event => {
    event.preventDefault()
    return save()
  }
  cancel.onclick = () => d.close()
  d.oncancel = event => { if (submit.disabled) event.preventDefault() }
  if (remove) remove.onclick = () => {
    const warning = initial.repeat === 'once' ? '' : ' Usuniesz też wszystkie powtórzenia.'
    confirmAction('Usunąć przypomnienie?', `„${initial.title}”.${warning}`, 'Usuń', () => save(true))
  }
  return d
}
