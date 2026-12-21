import { dialog, esc } from './common.js'
import { festivals } from './dates.js'
import { fromDay, monthLength, monthNames, oldMonthNames, festivalNames, toDay } from './calendar-ki.js'

const option = (value, label, selected) =>
  `<option value="${value}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`

function dayOptions(month, day) {
  const feast = festivals.find(f => f.before === month)
  const length = monthLength(month)
  const selected = Math.min(length, Math.max(feast ? 0 : 1, day))
  const days = Array.from({ length }, (_, i) => option(i + 1, i + 1, selected))
  if (feast) days.unshift(option(0, festivalNames[festivals.indexOf(feast)]+' ('+feast.name+')', selected))
  return days.join('')
}

export function dateFields(initial) {
  const { year, month, day } = fromDay(initial) ?? fromDay(toDay(2512, 1, 1))
  return `<div class="ki-fields">
    <label>Rok KI<input type="number" inputmode="numeric" name="year" min="1" max="9999" step="1" value="${year}" required></label>
    <label>Miesiąc<select name="month" required>${monthNames.map((name, i) => option(i + 1, name+' ('+oldMonthNames[i]+')', month)).join('')}</select></label>
    <label>Dzień<select name="day" required>${dayOptions(month, day)}</select></label>
    <small>Świąt szukaj na początku listy dni następnego miesiąca.</small>
  </div>`
}

export function bindDateFields(container, initial) {
  const year = container.querySelector('[name=year]')
  const month = container.querySelector('[name=month]')
  const day = container.querySelector('[name=day]')
  let shown = fromDay(initial)?.month
  month.oninput = month.onchange = () => {
    const next = Number(month.value)
    if (shown === next) return
    shown = next
    day.innerHTML = dayOptions(next, Number(day.value))
  }
  return () => {
    const n = day.value === '' ? null : toDay(Number(year.value), Number(month.value), Number(day.value))
    if (n === null) throw new Error('Wybierz prawidłowy dzień i rok od 1 do 9999 KI.')
    return n
  }
}

export function datePicker(initial, onPick, heading = 'Wybierz dzień') {
  const d = dialog(heading, `<form>
    ${dateFields(initial)}
    <p class="error" role="alert"></p>
    <div class="row end">
      <button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary">Wybierz</button>
    </div>
  </form>`)
  d.classList.add('ki-picker')
  const read = bindDateFields(d, initial)
  d.querySelector('[data-cancel]').onclick = () => d.close()
  d.querySelector('form').onsubmit = event => {
    event.preventDefault()
    try {
      onPick(read())
      d.close()
    } catch (error) {
      d.querySelector('[role=alert]').textContent = error.message
    }
  }
  return d
}
