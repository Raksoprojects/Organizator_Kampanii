import { dialog, esc, icon } from './common.js'

const colors = [
  ['gold', 'Złoty'], ['red', 'Czerwony'], ['blue', 'Niebieski'],
  ['green', 'Zielony'], ['violet', 'Fioletowy']
]

function boardForm(heading, className, fields, save) {
  const d = dialog(heading, `<form class="stack" autocomplete="off">
    ${fields}
    <p role="alert" class="error"></p>
    <div class="row end">
      <button type="button" data-cancel>Anuluj</button>
      <button class="primary" type="submit">${icon('check')} <span aria-live="polite">Zapisz</span></button>
    </div>
  </form>`)
  d.classList.add('bd-dialog', className)
  const form = d.querySelector('form')
  const error = form.querySelector('[role=alert]')
  const submit = form.querySelector('[type=submit]')
  const close = d.querySelector('[data-close]')
  form.querySelector('[data-cancel]').onclick = () => d.close()
  d.oncancel = event => { if (submit.disabled) event.preventDefault() }
  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled) return
    error.textContent = ''
    form.inert = close.disabled = submit.disabled = true
    submit.querySelector('span').textContent = 'Zapisuję…'
    try {
      await save(form.elements)
      d.close()
    } catch (err) {
      error.textContent = err.message || 'Nie udało się zapisać zmian.'
      form.inert = close.disabled = submit.disabled = false
      submit.querySelector('span').textContent = 'Zapisz'
    }
  }
  return d
}

export function boardTitle(initial, heading, onSave) {
  const d = boardForm(heading, 'bd-title', `
    <label>Nazwa tablicy<input name="title" value="${esc(initial)}" maxlength="160" required autofocus></label>`,
  async ({ title }) => {
    const name = title.value.trim()
    if (!name) throw new Error('Podaj nazwę tablicy.')
    await onSave(name)
  })
  d.querySelector('[name=title]').select()
  return d
}

function imageField(file) {
  return `<div class="bd-image">
    ${file ? `<img src="/api/image?file=${encodeURIComponent(file)}" alt="Obecny obraz">` : ''}
    <label>${file ? 'Zastąp obraz' : 'Wybierz obraz'}
      <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif" ${file ? '' : 'required autofocus'}>
      <small>JPG, PNG, GIF lub WebP do 8 MiB</small>
    </label>
  </div>`
}

export function editBoardNode(ctx, node, onSave) {
  const card = node.kind === 'card', image = node.kind === 'image'
  const heading = card ? 'Karta na tablicy' : image ? 'Obraz na tablicy' : 'Notatka na tablicy'
  const entry = card && ctx.index.byId.get(node.cardId)
  const fields = card
    ? `<strong class="row">${icon('file-text')} ${esc(entry?.title || 'Karta niedostępna')}</strong>`
    : `${image ? imageField(node.file) : ''}
      <label>Tytuł<input name="title" maxlength="160" value="${esc(node.title)}" ${image && !node.file ? '' : 'autofocus'}></label>`

  return boardForm(heading, 'bd-node', `
    ${fields}
    <label>${card ? 'Prywatny komentarz MG' : image ? 'Opis' : 'Treść notatki'}
      <textarea name="text" maxlength="4000" rows="5" ${card ? 'autofocus' : ''}>${esc(node.text)}</textarea>
      ${card ? '<small>Komentarz będzie widoczny tylko na tej tablicy.</small>' : ''}
    </label>
    <fieldset>
      <legend>Kolor</legend>
      <div class="bd-colors">
        ${colors.map(([value, name]) => `<label>
          <input type="radio" name="color" value="${value}" ${node.color === value ? 'checked' : ''}>
          ${name}
        </label>`).join('')}
      </div>
    </fieldset>`, async ({ title, text, file, color }) => {
    const next = { ...node, color: color.value, text: text.value.trim() }
    if (!card) next.title = title.value.trim()
    if (!card && !image && !next.title && !next.text) throw new Error('Podaj tytuł lub treść notatki.')
    if (image) {
      if (file.files[0]) next.file = await ctx.upload(file.files[0])
      if (!next.file) throw new Error('Wybierz obraz.')
    }
    onSave(next)
  })
}

export function editBoardEdge(edge, onSave) {
  return boardForm('Połączenie', 'bd-edge', `
    <label>Etykieta połączenia
      <input name="label" maxlength="120" value="${esc(edge.label)}" placeholder="np. szantażuje" autofocus>
    </label>
    <label class="row"><input type="checkbox" name="reverse"> Odwróć kierunek strzałki</label>`,
  ({ label, reverse }) => {
    const next = { ...edge, label: label.value.trim() }
    if (reverse.checked) [next.from, next.to] = [edge.to, edge.from]
    onSave(next)
  })
}
