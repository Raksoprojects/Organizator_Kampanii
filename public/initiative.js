import {byTitle, categories, esc, icon} from './common.js'
import {fold} from './links.js'

const limit = 80
const maxRound = 9999
const byInitiative = (a,b) => b.initiative - a.initiative

function control(action, symbol, label) {
  return `<button type="button" class="bare" data-turn="${action}" title="${esc(label)}" aria-label="${esc(label)}">${icon(symbol)}</button>`
}

function number(field, label, value, min, max) {
  return `<input type="number" data-stat="${field}" aria-label="${esc(label)}" title="${esc(label)}"
    min="${min}" max="${max}" step="1" value="${esc(value)}" ${min>=0?'inputmode="numeric"':''}>`
}

export function mountInitiative(host, initial, ctx, onChange) {
  const actors = (initial?.actors || []).map(a=>({...a})).sort(byInitiative)
  let current = actors.some(a=>a.id===initial.current) ? initial.current : ''
  let round = initial?.round || 1
  const cards = new Map(ctx.entries.filter(e=>!e.deleted && ['bn','bg','stworzenie'].includes(e.kind))
    .sort(byTitle).map(e=>[e.id,e]))
  const save = () => onChange({round,current,actors:actors.map(a=>({...a}))})
  const doc = host.ownerDocument
  const icons = root => doc.defaultView.lucide?.createIcons({root})

  host.innerHTML = `<section class="init-tracker" aria-label="Inicjatywa">
    <div class="init-title">
      <h3>Inicjatywa</h3>
      <small data-round></small>
      ${control('clear','trash-2','Wyczyść kolejkę')}
    </div>
    <div class="init-confirm" hidden>
      <p>Usunąć wszystkich uczestników i zacząć od pierwszej rundy?</p>
      <button type="button" data-turn="cancel">Anuluj</button>
      <button type="button" class="danger" data-turn="reset">Wyczyść kolejkę</button>
    </div>
    <div class="init-controls">
      <strong aria-live="polite"></strong>
      ${control('prev','chevron-left','Poprzednia tura')}
      <button type="button" class="primary" data-turn="next"></button>
    </div>
    <ol aria-label="Kolejność tur"></ol>
    <div class="init-add">
      <div class="init-lookup">
        <div class="init-find">
          <input type="text" data-name aria-label="Nazwa uczestnika" autocomplete="off" maxlength="120" placeholder="Wpisz nazwę lub szukaj karty…">
          ${control('search','book-open','Wybierz z kart')}
        </div>
        <div class="init-results" hidden></div>
        <button type="button" class="bare" data-turn="unlink" hidden></button>
      </div>
      <div class="init-stats">
        <label>Inicjatywa${number('initiative','Inicjatywa uczestnika',0,-999,999)}</label>
        <label>PŻ${number('maxHp','Początkowe punkty życia',10,1,9999)}</label>
        <button type="button" data-turn="add">${icon('plus')} Dodaj</button>
      </div>
      <p class="error" role="alert"></p>
    </div>
  </section>`
  const root = host.firstElementChild
  const find = selector => root.querySelector(selector)
  const list = find('ol')
  const rows = new Map()
  const clear = find('[data-turn=clear]'), confirm = find('.init-confirm')
  const prev = find('[data-turn=prev]'), next = find('[data-turn=next]')
  const add = find('.init-add'), message = find('[role=alert]')
  const name = find('[data-name]'), results = find('.init-results')
  const search = find('[data-turn=search]'), unlink = find('[data-turn=unlink]')
  const initiative = add.querySelector('[data-stat=initiative]'), maxHp = add.querySelector('[data-stat=maxHp]')
  let cardId = ''

  function refresh() {
    const index = actors.findIndex(a=>a.id===current)
    const atEnd = index===actors.length-1
    find('[data-round]').textContent = 'Runda '+round
    find('.init-controls').hidden = clear.hidden = list.hidden = !actors.length
    find('.init-controls strong').textContent = index<0 ? 'Kolejka · '+actors.length : actors[index].name
    prev.disabled = index<0 || (index===0 && round===1)
    next.textContent = index<0 ? 'Rozpocznij' : atEnd ? 'Nowa runda' : 'Dalej'
    next.disabled = atEnd && round>=maxRound
    for (const actor of actors) {
      const row = rows.get(actor.id)
      if (actor.id===current) row.setAttribute('aria-current','step')
      else row.removeAttribute('aria-current')
    }
    confirm.hidden = true
    find('[data-turn=add]').disabled = actors.length>=limit
    message.textContent = actors.length>=limit ? 'W kolejce jest już 80 uczestników.' : ''
  }

  function turn(id, delta=0) {
    current = id
    round += delta
    refresh()
    save()
    const row = rows.get(current)
    if (!row) return
    const box = list.getBoundingClientRect(), item = row.getBoundingClientRect()
    if (item.top<box.top) list.scrollTop -= box.top-item.top
    else if (item.bottom>box.bottom) list.scrollTop += item.bottom-box.bottom
  }

  function sort(edited) {
    actors.sort(byInitiative)
    // Nie odłączaj aktywnego pola, nawet jeżeli zmieni ono miejsce w kolejce.
    for (let i=0; i<actors.length; i++) {
      const row = rows.get(actors[i].id)
      if (list.children[i]===row) continue
      if (row===edited) {
        while (list.children[i]!==row) list.insertBefore(list.children[i],row.nextSibling)
      } else list.insertBefore(row,list.children[i] || null)
    }
  }

  function actorRow(a) {
    const row = doc.createElement('li')
    row.innerHTML = `<div class="init-person">
      ${control('choose','play','Przekaż turę · '+a.name)}
      <b>${esc(a.name)}</b>
      ${cards.has(a.cardId) ? control('open','book-open','Otwórz kartę · '+cards.get(a.cardId).title) : ''}
      ${control('remove','x','Usuń z kolejki · '+a.name)}
    </div>
    <div class="init-life">
      <label>Inic. ${number('initiative','Inicjatywa · '+a.name,a.initiative,-999,999)}</label>
      <span>PŻ</span>
      ${control('minus','minus','Odejmij PŻ · '+a.name)}
      ${number('hp','PŻ · '+a.name,a.hp,0,a.maxHp)}
      <span>/</span>
      ${number('maxHp','Maksymalne PŻ · '+a.name,a.maxHp,1,9999)}
      ${control('plus','plus','Przywróć PŻ · '+a.name)}
    </div>`
    const hp = row.querySelector('[data-stat=hp]')
    function health() {
      hp.max = a.maxHp
      hp.value = a.hp
      row.classList.toggle('init-zero',a.hp===0)
      row.querySelector('[data-turn=minus]').disabled = a.hp===0
      row.querySelector('[data-turn=plus]').disabled = a.hp===a.maxHp
    }
    let priorHp
    row.addEventListener('focusin',ev => {
      if (ev.target.dataset.stat==='maxHp') priorHp = a.hp
    })
    row.oninput = ev => {
      const input = ev.target, stat = input.dataset.stat
      if (!input.value || !input.validity.valid) return
      a[stat] = input.valueAsNumber
      if (stat==='initiative') sort(row)
      else {
        if (stat==='maxHp') a.hp = Math.min(priorHp??a.hp, a.maxHp)
        health()
      }
      save()
    }
    row.addEventListener('focusout',ev => {
      const stat = ev.target.dataset.stat
      if (stat) ev.target.value = a[stat]
    })
    row.onclick = ev => {
      const action = ev.target.closest('[data-turn]')?.dataset.turn
      if (action==='choose') turn(a.id)
      if (action==='open') ctx.openCard(a.cardId)
      if (action==='minus' || action==='plus') {
        a.hp += action==='plus' ? 1 : -1
        health()
        save()
      }
      if (action==='remove') {
        const i = actors.indexOf(a)
        actors.splice(i,1)
        rows.delete(a.id)
        row.remove()
        if (!actors.length) { current=''; round=1 }
        else if (current===a.id) {
          current = (actors[i] || actors[0]).id
          if (!actors[i]) round = Math.min(maxRound,round+1)
        }
        refresh()
        save()
      }
    }
    health()
    rows.set(a.id,row)
    return row
  }

  function showCards(open) {
    results.hidden = !open
    search.setAttribute('aria-expanded',String(open))
    if (!open) return
    const query = fold(name.value.trim())
    const matches = []
    for (const e of cards.values()) {
      if (fold([e.title,...(e.aliases||[])].join(' ')).includes(query)) matches.push(e)
      if (matches.length===12) break
    }
    results.innerHTML = matches.map(e=>`<button type="button" data-pick-card="${esc(e.id)}">
      ${esc(e.title)} <small>${esc(categories[e.kind][2])}</small></button>`).join('') || '<small>Brak pasujących kart. Możesz dodać samą nazwę.</small>'
  }
  function selectCard(e) {
    cardId = e?.id || ''
    unlink.hidden = !e
    unlink.textContent = e ? '× Odłącz kartę · '+e.title : ''
    if (e) name.value = e.title.slice(0,120)
    showCards(false)
  }
  function append() {
    if (actors.length>=limit) return
    if (!name.value.trim()) {
      message.textContent = 'Podaj nazwę lub wybierz kartę.'
      return name.focus()
    }
    for (const input of [initiative,maxHp]) {
      if (!input.value || !input.validity.valid) {
        message.textContent = 'Wpisz liczbę całkowitą od '+input.min+' do '+input.max+'.'
        return input.focus()
      }
    }
    const a = {id:crypto.randomUUID(), name:name.value.trim(), initiative:initiative.valueAsNumber,
      hp:maxHp.valueAsNumber, maxHp:maxHp.valueAsNumber, cardId}
    actors.push(a)
    const row = actorRow(a)
    list.append(row)
    icons(row)
    sort()
    selectCard(null)
    name.value = ''
    refresh()
    save()
    name.focus()
  }
  name.oninput = () => showCards(!cardId && !!name.value.trim())
  search.hidden = !cards.size
  search.onclick = () => showCards(results.hidden)
  unlink.onclick = () => { selectCard(null); name.focus() }
  results.onclick = ev => {
    const button = ev.target.closest('[data-pick-card]')
    if (!button) return
    selectCard(cards.get(button.dataset.pickCard))
    initiative.focus()
    initiative.select()
  }
  add.onkeydown = ev => {
    if (ev.key==='Escape') showCards(false)
    if (ev.key==='Enter' && ev.target.matches('input') && !ev.isComposing) {
      ev.preventDefault()
      append()
    }
  }
  find('[data-turn=add]').onclick = append
  clear.onclick = () => { confirm.hidden=false; find('[data-turn=cancel]').focus() }
  find('[data-turn=cancel]').onclick = () => { confirm.hidden=true; clear.focus() }
  find('[data-turn=reset]').onclick = () => {
    actors.length = 0
    list.replaceChildren()
    rows.clear()
    round=1
    turn('')
  }
  prev.onclick = () => {
    const i = actors.findIndex(a=>a.id===current)
    turn(actors.at(i-1).id, i===0 ? -1 : 0)
  }
  next.onclick = () => {
    const i = actors.findIndex(a=>a.id===current)+1
    turn(actors[i%actors.length].id, i===actors.length ? 1 : 0)
  }
  list.append(...actors.map(actorRow))
  refresh()
  icons(root)
}
