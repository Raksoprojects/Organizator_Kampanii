import { dialog, esc, icon } from './common.js'
import { freeSpot, WIDTH, HEIGHT, STEP_X, STEP_Y } from './board-geometry.js'
import { confirmed } from './dates.js'

async function addCards(ctx, entries, url, id, title, chain, retry = true) {
  const board = id ? await ctx.api(url + '&id=' + encodeURIComponent(id))
    : { rev: 0, state: { title, nodes: [], edges: [] } }
  if (board.archived) throw Error('Ta tablica jest już w archiwum. Wybierz inną lub utwórz nową.')
  const nodes = [...board.state.nodes]
  const existing = new Set(nodes.filter(n => n.kind === 'card').map(n => n.cardId))
  const add = entries.filter(e => !existing.has(e.id))
  if (!add.length) return { id, existing: true }
  if (nodes.length + add.length > 200) throw Error('Za mało miejsca na tablicy. Wolne miejsca · ' + (200 - nodes.length))
  const cx = nodes.length ? nodes.reduce((sum, n) => sum + n.x, 0) / nodes.length + WIDTH / 2 : 0
  const cy = nodes.length ? nodes.reduce((sum, n) => sum + n.y, 0) / nodes.length + HEIGHT / 2 : 0
  const state = { ...board.state, nodes }
  const columns = Math.ceil(Math.sqrt(add.length))
  add.forEach((entry,i)=>{
    // Kolejny rząd zaczynamy tuż pod końcem poprzedniego, bez przecinania kart.
    const row = Math.floor(i / columns), column = i % columns
    const pos = id ? freeSpot(nodes,cx,cy) : {
      x: (row % 2 ? columns - column - 1 : column) * STEP_X,
      y: row * STEP_Y
    }
    const card = { id: crypto.randomUUID(), kind: 'card', cardId: entry.id, color: confirmed(entry)?'blue':'gold', ...pos }
    if (!id && chain && i) state.edges.push({id:crypto.randomUUID(),from:nodes.at(-1).id,to:card.id,label:'następnie'})
    nodes.push(card)
  })
  try {
    return await ctx.api('/api/boards', { scope: ctx.scope, ...(id ? { id } : {}), rev: board.rev, op: 'save', state })
  } catch (err) {
    // Po konflikcie ponownie sprawdź obecność karty i wolne miejsce w najnowszym układzie.
    if (err.status === 409 && id && retry) return addCards(ctx, entries, url, id, title, chain, false)
    throw err
  }
}

export async function attachBoard(ctx, entry) {
  const entries = Array.isArray(entry) ? entry : [entry]
  if (!entries.length) return
  const multi = entries.length > 1
  const url = '/api/boards?scope=' + encodeURIComponent(ctx.scope)
  const d = dialog(multi?'Dodaj wydarzenia na tablicę':'Dodaj kartę na tablicę', `<form class="stack wb-attach">
    <div><h3>${multi?'Wybrane wydarzenia · '+entries.length:esc(entries[0].title)}</h3><small>${esc(ctx.title)} · Tylko MG</small></div>
    <label>Wybierz tablicę<select name="board" disabled><option>Wczytywanie…</option></select></label>
    <label hidden>Nazwa nowej tablicy<input name="title" maxlength="160" required disabled></label>
    ${multi?`<label class="row" hidden><input name="chain" type="checkbox">Połącz strzałkami w kolejności z osi</label>
      <small>Wpisy zachowają dotychczasowe statusy. Karty obecne na tablicy zostaną pominięte.</small>`:''}
    <p class="error" role="alert"></p>
    <div class="row end"><button type="button" data-cancel>Anuluj</button>
      <button class="primary" type="submit" disabled>Dodaj i otwórz ${icon('arrow-right')}</button></div>
  </form>`)
  const form = d.querySelector('form'), close = d.querySelector('[data-close]')
  const { board, title, chain } = form.elements
  const submit = form.querySelector('[type=submit]'), error = form.querySelector('[role=alert]')
  form.querySelector('[data-cancel]').onclick = () => d.close()
  d.oncancel = ev => { if (form.inert) ev.preventDefault() }
  board.onchange = () => {
    error.textContent = ''
    title.closest('label').hidden = title.disabled = !!board.value
    if (chain) chain.closest('label').hidden = chain.disabled = !!board.value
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
      const result = await addCards(ctx, entries, url, board.value, title.value.trim(), chain?.checked)
      d.close()
      if (ctx.active()) {
        ctx.go('boards', result.id)
        if (result.existing) ctx.toast(multi?'Wszystkie wybrane karty są już na tablicy.':'Ta karta jest już na tablicy.')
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
