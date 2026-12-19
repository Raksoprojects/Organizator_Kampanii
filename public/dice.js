import { icon } from './common.js'

const sizes = [4, 5, 6, 8, 10, 12, 20, 100]

function integer(n, min, max) {
  return Number.isInteger(n) && n >= min && n <= max
}

// W teście zmieniamy próg, w zwykłym rzucie sumę oczek.
export function rollDice({ sides = 100, count = 1, modifier = 0, target = null }, random = Math.random) {
  if (!sizes.includes(sides) || !integer(count, 1, 100) || !integer(modifier, -999, 999))
    throw new RangeError('Sprawdź rodzaj kości, ich liczbę i modyfikator.')
  if (target !== null && (sides !== 100 || count !== 1 || !integer(target, 0, 999)))
    throw new RangeError('Próg dotyczy testu jedną k100.')
  const rolls = Array.from({ length: count }, () => Math.floor(random() * sides) + 1)
  const sum = rolls.reduce((a, b) => a + b, 0)
  const limit = target === null ? null : target + modifier
  const total = limit === null ? sum + modifier : sum
  const change = modifier ? (modifier > 0 ? ' + ' : ' − ') + Math.abs(modifier) : ''
  const detail = limit === null
    ? count + 'k' + sides + change + (count > 1 || modifier ? ' · ' + rolls.join(' + ') + change : '')
    : 'Test k100 · próg ' + target + change + (modifier ? ' = ' + limit : '')
  return { rolls, total, detail, within: limit === null ? null : total <= limit }
}

export function mountDice(host) {
  host.innerHTML = `<section class="mg-dice" aria-label="Kości MG">
    <div class="mg-dice-modes">
      <button type="button" aria-pressed="true">Test k100</button>
      <button type="button" aria-pressed="false">Rzut kośćmi</button>
    </div>
    <form aria-label="Test k100">
      <div class="mg-dice-fields">
        <label>Próg testu<input type="number" name="target" min="0" max="999" placeholder="bez progu"></label>
        <label>Zmiana progu<input type="number" name="modifier" min="-999" max="999" disabled placeholder="0"></label>
      </div>
      <button type="submit" class="primary">${icon('dices')} Rzuć k100</button>
    </form>
    <form aria-label="Rzut kośćmi" hidden>
      <div class="mg-dice-fields">
        <label>Liczba<input type="number" name="count" min="1" max="100" required value="1"></label>
        <label>Kość<select name="sides">${sizes.map(s => `<option value="${s}" ${s === 10 ? 'selected' : ''}>k${s}</option>`).join('')}</select></label>
        <label>Dodaj<input type="number" name="modifier" min="-999" max="999" placeholder="0"></label>
      </div>
      <button type="submit" class="primary">${icon('dices')} Rzuć kośćmi</button>
    </form>
    <div class="mg-dice-result" role="status" aria-atomic="true"></div>
    <details hidden>
      <summary>Historia rzutów · <span></span></summary>
      <ol aria-label="Ostatnie rzuty"></ol>
      <button type="button" class="bare">Wyczyść historię</button>
    </details>
  </section>`
  const dice = host.querySelector('.mg-dice')
  const modes = dice.querySelectorAll('.mg-dice-modes button')
  const forms = dice.querySelectorAll('form')
  const test = forms[0]
  const result = dice.querySelector('.mg-dice-result')
  const history = dice.querySelector('details')
  const list = history.querySelector('ol')
  modes.forEach((button, i) => {
    button.onclick = () => {
      forms.forEach((form, j) => {
        form.hidden = i !== j
        modes[j].setAttribute('aria-pressed', String(i === j))
      })
    }
  })
  test.oninput = () => {
    const { target, modifier } = test.elements
    modifier.disabled = !target.value
    if (modifier.disabled) modifier.value = ''
  }
  function show(roll) {
    const number = host.ownerDocument.createElement('strong')
    number.textContent = roll.total
    const info = host.ownerDocument.createElement('span')
    info.textContent = roll.detail
    if (roll.within !== null) {
      const label = host.ownerDocument.createElement('b')
      label.className = roll.within ? 'mg-dice-low' : 'mg-dice-high'
      label.textContent = roll.within ? 'W progu' : 'Powyżej progu'
      info.prepend(label)
    }
    result.replaceChildren(number, info)
    const row = host.ownerDocument.createElement('li')
    row.append(number.cloneNode(true), info.cloneNode(true))
    list.prepend(row)
    if (list.childElementCount > 20) list.lastElementChild.remove()
    history.querySelector('summary span').textContent = list.childElementCount
    history.hidden = false
    list.scrollTop = 0
  }
  for (const form of forms) {
    form.onsubmit = event => {
      event.preventDefault()
      event.stopPropagation()
      const { count, sides, target, modifier } = form.elements
      show(rollDice({
        sides: sides ? Number(sides.value) : 100,
        count: count ? count.valueAsNumber : 1,
        target: target?.value ? target.valueAsNumber : null,
        modifier: modifier.disabled ? 0 : Number(modifier.value)
      }))
    }
  }
  history.querySelector('button').onclick = () => {
    result.replaceChildren()
    list.replaceChildren()
    history.open = false
    history.hidden = true
    dice.querySelector('form:not([hidden]) button').focus()
  }
}
