import { dialog, esc, icon } from './common.js'
import { freeSpot, WIDTH, HEIGHT } from './board-geometry.js'

async function addCard(ctx, entry, url, id, title, retry = true) {
  const board = id ? await ctx.api(url + '&id=' + encodeURIComponent(id))
    : { rev: 0, state: { title, nodes: [], edges: [] } }
  if (board.archived) throw Error('Ta tablica jest już w archiwum. Wybierz inną lub utwórz nową.')
  const { nodes } = board.state
  if (nodes.some(n => n.kind === 'card' && n.cardId === entry.id)) return { id, existing: true }
  if (nodes.length >= 200) throw Error('Tablica zawiera już 200 elementów. Wybierz inną lub utwórz nową.')
  const cx = nodes.length ? nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length + WIDTH / 2 : 0
  const cy = nodes.length ? nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length + HEIGHT / 2 : 0
  const card = { id: crypto.randomUUID(), kind: 'card', cardId: entry.id, color: 'gold', ...freeSpot(nodes, cx, cy) }
  const state = { ...board.state, nodes: [...nodes, card] }
  try {
    return await ctx.api('/api/boards', { scope: ctx.scope, ...(id ? { id } : {}), rev: board.rev, op: 'save', state })
  } catch (err) {
    // Po konflikcie ponownie sprawdź obecność karty i wolne miejsce w najnowszym układzie.
    if (err.status === 409 && id && retry) return addCard(ctx, entry, url, id, title, false)
    throw err
  }
}

export async function attachBoard(ctx, entry) {
  const url = '/api/boards?scope=' + encodeURIComponent(ctx.scope)
  const d = dialog('Dodaj kartę na tablicę', `<form class="stack">
    <div><h3>${esc(entry.title)}</h3><small>${esc(ctx.title)} · Tylko MG</small></div>
    <label>Wybierz tablicę<select name="board" disabled><option>Wczytywanie…</option></select></label>
    <label hidden>Nazwa nowej tablicy<input name="title" maxlength="160" required disabled></label>
    <p class="error" role="alert"></p>
    <div class="row end"><button type="button" data-cancel>Anuluj</button>
      <button class="primary" type="submit" disabled>Dodaj i otwórz ${icon('arrow-right')}</button></div>
  </form>`)
  const form = d.querySelector('form'), close = d.querySelector('[data-close]')
  const { board, title } = form.elements
  const submit = form.querySelector('[type=submit]'), error = form.querySelector('[role=alert]')
  form.querySelector('[data-cancel]').onclick = () => d.close()
  d.oncancel = ev => { if (form.inert) ev.preventDefault() }
  board.onchange = () => {
    error.textContent = ''
    title.closest('label').hidden = title.disabled = !!board.value
    if (!board.value) title.focus()
  }
  form.onsubmit = async ev => {
    ev.preventDefault()
    if (form.inert || submit.disabled) return
    if (!board.value && !title.value.trim()) {
      error.textContent = 'Podaj nazwę tablicy.'
      return title.focus()
    }
    form.inert = close.disabled = true
    error.textContent = ''
    try {
      const result = await addCard(ctx, entry, url, board.value, title.value.trim())
      d.close()
      if (ctx.active()) {
        ctx.go('boards', result.id)
        if (result.existing) ctx.toast('Ta karta jest już na tablicy.')
      }
    } catch (err) {
      error.textContent = err.status === 409 ? 'Tablica znów się zmieniła. Spróbuj dodać kartę ponownie.' : err.message
    } finally { form.inert = close.disabled = false }
  }
  try {
    const active = (await ctx.api(url)).filter(b => !b.archived)
    if (!d.open) return
    board.innerHTML = active.map(b => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')
      + '<option value="">Nowa tablica</option>'
    board.closest('label').hidden = !active.length
    board.disabled = submit.disabled = false
    board.onchange()
    if (active.length) board.focus()
  } catch (err) {
    board.closest('label').hidden = true
    error.textContent = err.message
  }
}
