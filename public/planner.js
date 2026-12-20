import { byTitle, categories, clean, dialog, esc, icon } from './common.js'
import { fold } from './links.js'
import { isOpen, confirmed, chapterName, chapterOf } from './dates.js'

export function recapPatch(entry,{date,report,gm}){
  if(entry.kind!=='sesja'||!isOpen(entry))throw Error('Otwórz plan sesji.')
  const actual=report.trim()
  if(!actual)throw Error('Wpisz, co rzeczywiście wydarzyło się na sesji.')
  const heading='## Na sesji — co gracze widzieli'
  const original=entry.body||''
  const placeholder=/^## Na sesji — co gracze widzieli\r?\n- …[ \t]*(?=\r?\n\r?\n## |$)/m
  const body=placeholder.test(original)
    ? original.replace(placeholder,()=>heading+'\n'+actual)
    : [original,heading+'\n'+actual].filter(Boolean).join('\n\n')
  const patch={status:'rozegrana',date:date.trim(),body}
  if(gm.trim())patch.gm=[entry.gm,gm.trim()].filter(Boolean).join('\n\n')
  if(entry.meta&&('status' in entry.meta||'data_swiata' in entry.meta)){
    patch.meta={...entry.meta}
    if('status' in patch.meta)patch.meta.status=patch.status
    if('data_swiata' in patch.meta)patch.meta.data_swiata=patch.date
  }
  return patch
}

export async function recapSession(entry,ctx){
  const key=entry.id,scope=ctx.scope
  const {rev,state}=await ctx.api('/api/screen?'+new URLSearchParams({scope,key}))
  if(!ctx.active())return
  if(state){
    ctx.go('screen',key)
    return ctx.toast('Otwieram zapisane notatki. Wybierz „Podsumuj”, aby zatwierdzić relację i sceny.')
  }
  const d=dialog('Podsumuj sesję',`<form class="stack">
    <p><strong>${esc(entry.title)}</strong></p>
    <p class="muted">Po zapisie sesja trafi do kroniki. Zachowasz jej plan. Powiązane propozycje pozostaną bez zmian, a gracze nie otrzymają żadnych materiałów.</p>
    <label>Data w świecie<input name="date" value="${esc(entry.date)}" placeholder="Data lub przedział"></label>
    <label>Co gracze widzieli<textarea name="report" required rows="6" autofocus placeholder="Zapisz przebieg spotkania. Użyj [[linków]] do kart postaci."></textarea></label>
    <label>Za kulisami · tylko MG<textarea name="gm" rows="3" placeholder="Sekrety i ustalenia do kolejnej sesji"></textarea></label>
    <p role="alert" class="error"></p>
    <button class="primary" type="submit">${icon('book-check')} Zapisz jako rozegraną</button>
  </form>`)
  const form=d.querySelector('form'),close=d.querySelector('[data-close]')
  const changed=()=>form.elements.report.value||form.elements.gm.value||form.elements.date.value!==(entry.date||'')
  const warn=event=>{if(d.open&&changed())event.preventDefault()}
  window.addEventListener('beforeunload',warn)
  d.addEventListener('close',()=>window.removeEventListener('beforeunload',warn))
  const cancel=()=>{
    if(form.inert)return
    if(!changed())return d.close()
    const check=dialog('Odrzucić podsumowanie?',`<div class="row end"><button data-back>Wróć do edycji</button><button class="danger" data-discard>Odrzuć</button></div>`)
    check.querySelector('[data-back]').onclick=()=>check.close()
    check.querySelector('[data-discard]').onclick=()=>{check.close();d.close()}
  }
  close.onclick=cancel
  d.oncancel=ev=>{ev.preventDefault();cancel()}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(form.inert)return
    try{
      const state=Object.fromEntries(new FormData(form))
      if(!state.report.trim())throw Error('Wpisz, co rzeczywiście wydarzyło się na sesji.')
      form.inert=close.disabled=true
      await ctx.api('/api/screen',{scope,key,rev,state,base:ctx.base,op:'finish'})
      d.close()
      ctx.toast('Sesja trafiła do kroniki. Powiązane sceny zachowały swoje statusy.')
      await ctx.screenSaved('entry',key).catch(()=>ctx.toast('Zapisano sesję. Odśwież stronę, aby zobaczyć zmiany.'))
    }catch(error){form.querySelector('[role=alert]').textContent=error.message}
    finally{form.inert=close.disabled=false}
  }
}

const byScene = (a, b) => (a.order || Infinity) - (b.order || Infinity) || byTitle(a, b)
const step = e => e.next?.trim() || (e.kind === 'konsekwencja' && e.notes?.trim()) || ''

export function draft(goal, scenes, cards, index) {
  function link(e) {
    const target = [e.title, e.path, ...(e.aliases || [])].find(s =>
      s && !/[#|\[\]\r\n]/.test(s) && index.resolve(s)?.id === e.id)
    if (!target) return clean(e.title) // Powiązanie po ID zostaje w edytorze.
    const label = target !== e.title && !/[|\[\]\r\n]/.test(e.title) ? '|' + e.title : ''
    return `[[${target}${label}]]`
  }
  const sections = ['## Cel sesji\n' + (goal || '…')]
  // Prywatne karty pozostają w powiązaniach. Nawet tytuł może zdradzać sekret.
  const visible = e => e.meta?.tylko_mg !== true && e.kind !== 'sekret'
  scenes = scenes.filter(visible)
  cards = cards.filter(visible)
  const next = step
  for (const [title, rows, info] of [
    ['Wątki', cards.filter(e => e.kind === 'wątek'), next],
    ['Konsekwencje do rozstrzygnięcia', cards.filter(e => e.kind === 'konsekwencja'), next],
    ['Tło wydarzeń', cards.filter(e => e.kind === 'wydarzenie' && confirmed(e)).sort(byScene), e => clean(e.date)],
    ['Karty pomocnicze', cards.filter(e => !['wątek', 'konsekwencja', 'wydarzenie'].includes(e.kind)), e => categories[e.kind][2]]
  ]) {
    if (rows.length) sections.push('## ' + title + '\n' +
      rows.map(e => '- ' + [link(e), info(e)].filter(Boolean).join(' — ')).join('\n'))
  }
  sections.push('## Plan scen')
  for (const [i, e] of (scenes.length ? scenes : [null]).entries()) {
    sections.push(`### ${i + 1}. ${e ? link(e) : '…'}
- **Następny krok** · ${e && next(e) || '…'}
- **Wynik** · …`)
  }
  sections.push('## Na sesji — co gracze widzieli\n- …', '## Decyzje graczy\n- …', '## Konsekwencje\n- …', '## Na następną sesję\n- …')
  return sections.join('\n\n')
}

export function planSession(ctx, initial = []) {
  const entries = ctx.entries.filter(e => !e.deleted)
  const order = 1 + Math.max(0, ...entries.filter(e => e.kind === 'sesja').map(e => e.order || 0))
  const proposal = e => e.kind === 'wydarzenie' && !confirmed(e) && isOpen(e)
  const proposals = entries.filter(proposal).sort(byScene)
  const history = entries.filter(e => e.kind === 'wydarzenie' && confirmed(e)).sort(byScene)
  const library = entries.filter(e => {
    if (e.kind === 'wydarzenie') return proposal(e) || confirmed(e)
    if (e.kind === 'wątek' || e.kind === 'konsekwencja') return isOpen(e)
    return e.kind !== 'szablon'
  })
  const groups = [
    ['Proponowane sceny', proposals],
    ['Otwarte wątki', library.filter(e => e.kind === 'wątek')],
    ['Otwarte konsekwencje', library.filter(e => e.kind === 'konsekwencja')],
    ['Przypięte', library.filter(e => e.pinned)],
    ['Historia świata', history],
    ['Wszystkie grupy', library],
    ...['bn','bg','lokacja','frakcja','przedmiot','mapa','notatka','stworzenie','sekret','źródło','indeks','sesja']
      .map(kind => [categories[kind][0], library.filter(e => e.kind === kind)])
  ]
  const chapters = [...new Set(proposals.map(chapterOf))].sort((a,b) => (a || Infinity) - (b || Infinity))
  const scenes = [], cards = []
  const bucket = e => proposal(e) ? scenes : cards
  for (const item of initial) {
    const e = ctx.index.byId.get(item.id)
    if (e?.kind !== 'wydarzenie' || e.deleted || !(proposal(e) || confirmed(e))) continue
    const items = bucket(e)
    if (!items.includes(e)) items.push(e)
  }
  const d = dialog('Zaplanuj sesję ' + order, `<div class="stack">
    <label>Cel sesji<input name="goal" autofocus placeholder="Co drużyna chce osiągnąć?"></label>
    <div class="pl-columns">
      <section>
        <div class="pl-filters row">
          <select aria-label="Rodzaj materiału">
            ${groups.map(([name, list], i) => `<option value="${i}" ${list.length ? '' : 'disabled'}>${name} (${list.length})</option>`).join('')}
          </select>
          <select aria-label="Rozdział sceny" data-chapter>
            <option value="">Wszystkie rozdziały</option>
            ${chapters.map(n => `<option value="${n}">${chapterName(n)}</option>`).join('')}
          </select>
        </div>
        <div class="row pl-search">
          <input type="search" aria-label="Szukaj w grupie" placeholder="Nazwa, alias, data lub tag…">
          <small aria-live="polite" data-count></small>
        </div>
        <div class="pl-source"></div>
      </section>
      <section>
        <div class="row pl-top"><h3>Plan sesji</h3><small aria-live="polite" data-totals></small></div>
        <div class="pl-plan"></div>
      </section>
    </div>
    <footer class="row"><small>Szkic zapiszesz w edytorze. Wybór scen pozostawia je w propozycjach.</small>
      <button class="primary" data-draft>Otwórz szkic ${icon('arrow-right')}</button></footer>
  </div>`)
  d.classList.add('pl-dialog')
  const group = d.querySelector('select'), search = d.querySelector('[type=search]')
  const chapter = d.querySelector('[data-chapter]'), goal = d.querySelector('[name=goal]')
  const source = d.querySelector('.pl-source'), plan = d.querySelector('.pl-plan')
  const dirty = () => goal.value.trim() || scenes.length || cards.length
  const warn = event => { if (d.open && dirty()) event.preventDefault() }
  window.addEventListener('beforeunload', warn)
  d.addEventListener('close', () => window.removeEventListener('beforeunload', warn))
  const cancel = () => {
    if (!dirty()) return d.close()
    const check = dialog('Odrzucić plan sesji?', `<p>Cel sesji i wybór kart nie zostały zapisane.</p>
      <div class="row end"><button data-back>Wróć do planu</button><button class="danger" data-discard>Odrzuć</button></div>`)
    check.querySelector('[data-back]').onclick = () => check.close()
    check.querySelector('[data-discard]').onclick = () => { check.close(); d.close() }
  }
  d.querySelector('[data-close]').onclick = cancel
  d.oncancel = event => { event.preventDefault(); cancel() }
  const move = (action, symbol, label, disabled = false) =>
    `<button class="bare" data-move="${action}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon(symbol)}</button>`
  const keys = new Map()
  function searchKey(e) {
    if (!keys.has(e)) keys.set(e, fold([
      e.title, e.aliases, e.tags, e.kind, e.status, e.date, e.era, e.lane, e.summary, step(e),
      chapterOf(e) ? chapterName(chapterOf(e)) + ' ' + chapterOf(e) : ''
    ].join(' ')))
    return keys.get(e)
  }
  const label = e => proposal(e) ? chapterName(chapterOf(e)) :
    e.kind === 'wydarzenie' ? 'Historia świata' : categories[e.kind][2]
  let limit = 50
  function renderSource() {
    const pool = groups[group.value][1]
    chapter.hidden = pool !== proposals || !chapters.some(Boolean)
    const words = fold(search.value).trim().split(/\s+/).filter(Boolean)
    const results = pool.filter(e => (chapter.hidden || !chapter.value || chapterOf(e) === +chapter.value)
      && words.every(w => searchKey(e).includes(w)))
    d.querySelector('[data-count]').textContent = 'Wyniki · ' + results.length
    source.innerHTML = results.slice(0, limit).map(e => {
      const chosen = bucket(e).includes(e)
      const info = [label(e), e.meta?.tylko_mg ? 'Tylko MG' : e.status, clean(e.date || (!e.meta?.tylko_mg && e.kind !== 'sekret' ? step(e) : ''))].filter(Boolean).join(' · ')
      return `<button data-pick="${esc(e.id)}" aria-pressed="${chosen}">
        <span>${esc(e.title)}<small>${esc(info.slice(0, 130))}</small></span>${icon(chosen ? 'check' : 'plus')}</button>`
    }).join('') || '<p class="muted">Brak wpisów. Wybierz inną grupę lub zmień wyszukiwanie.</p>'
    if (limit < results.length) source.insertAdjacentHTML('beforeend', '<button data-more>Pokaż kolejne</button>')
    window.lucide.createIcons({root: source})
  }
  function renderPlan() {
    d.querySelector('[data-totals]').textContent = 'Sceny · ' + scenes.length + '  /  Materiały · ' + cards.length
    const list = (items, isScene) => items.map((e, i) => `
      <div class="row" data-id="${esc(e.id)}">
        <span>${isScene ? (i + 1) + '. ' : ''}${esc(e.title)}<small>${esc(label(e))}</small></span>
        ${isScene ? move('up', 'arrow-up', 'Przesuń wyżej', !i) +
          move('down', 'arrow-down', 'Przesuń niżej', i === items.length - 1) : ''}
        ${move('remove', 'x', 'Usuń z planu')}
      </div>`).join('')
    plan.innerHTML = (list(scenes, true) || '<p class="muted">Dodaj sceny lub zostaw miejsce na improwizację.</p>') +
      (cards.length ? '<h3>Materiały</h3>' + list(cards, false) : '')
    window.lucide.createIcons({root: plan})
  }
  group.value = String(cards.length && !scenes.length ? 4 : Math.max(0, groups.findIndex(([, list]) => list.length)))
  const filter = () => { limit = 50; source.scrollTop = 0; renderSource() }
  group.onchange = () => { search.value = ''; filter() }
  chapter.onchange = search.oninput = filter
  source.onclick = event => {
    if (event.target.closest('[data-more]')) {
      const previous = limit
      limit += 50
      renderSource()
      source.children[previous]?.focus()
      return
    }
    const button = event.target.closest('[data-pick]')
    if (!button) return
    const e = ctx.index.byId.get(button.dataset.pick), items = bucket(e)
    const i = items.indexOf(e)
    if (i !== -1) items.splice(i, 1)
    else {
      const before = items === scenes ? items.findIndex(other => byScene(e, other) < 0) : -1
      items.splice(before < 0 ? items.length : before, 0, e)
    }
    renderSource()
    renderPlan()
    const next = [...source.querySelectorAll('[data-pick]')].find(b => b.dataset.pick === e.id)
    next?.focus({ preventScroll: true })
  }
  plan.onclick = event => {
    const action = event.target.closest('[data-move]')?.dataset.move
    if (!action) return
    const e = ctx.index.byId.get(event.target.closest('[data-id]').dataset.id)
    const items = bucket(e), i = items.indexOf(e)
    items.splice(i, 1)
    if (action !== 'remove') items.splice(i + (action === 'up' ? -1 : 1), 0, e)
    if (action === 'remove') renderSource()
    renderPlan()
    const row = [...plan.querySelectorAll('[data-id]')].find(row => row.dataset.id === e.id)
    row?.querySelector(`[data-move="${action}"]:enabled, [data-move="remove"]`)?.focus()
  }
  d.querySelector('[data-draft]').onclick = () => {
    const body = draft(goal.value.trim(), scenes, cards, ctx.index)
    d.close()
    ctx.create('sesja', { order, title: 'Sesja ' + order, body, related: [...scenes, ...cards].map(e => e.id) })
  }
  renderSource()
  renderPlan()
  return d
}
