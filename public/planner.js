import { byTitle, categories, clean, dialog, esc, icon, icons } from './common.js'
import { fold } from './links.js'
import { isOpen } from './dates.js'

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

export function recapSession(entry,ctx){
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
      const patch=recapPatch(entry,Object.fromEntries(new FormData(form)))
      form.inert=close.disabled=true
      await ctx.persist(entry,patch)
      d.close()
      ctx.toast('Sesja trafiła do kroniki. Powiązane sceny zachowały swoje statusy.')
    }catch(error){form.querySelector('[role=alert]').textContent=error.message}
    finally{form.inert=close.disabled=false}
  }
}

const byScene = (a, b) => (a.order || Infinity) - (b.order || Infinity) || byTitle(a, b)
const step = e => e.next?.trim() || (e.kind === 'konsekwencja' && e.notes?.trim()) || ''

function draft(goal, scenes, cards, index) {
  function link(e) {
    const target = [e.title, e.path, ...(e.aliases || [])].find(s =>
      s && !/[#|\[\]\r\n]/.test(s) && index.resolve(s)?.id === e.id)
    if (!target) return clean(e.title) // Powiązanie po ID zostaje w edytorze.
    const label = target !== e.title && !/[|\[\]\r\n]/.test(e.title) ? '|' + e.title : ''
    return `[[${target}${label}]]`
  }
  const sections = ['## Cel sesji\n' + (goal || '…')]
  for (const [title, rows] of [
    ['Wątki', cards.filter(e => e.kind === 'wątek')],
    ['Konsekwencje do rozstrzygnięcia', cards.filter(e => e.kind === 'konsekwencja')],
    ['Karty pomocnicze', cards.filter(e => !['wątek', 'konsekwencja'].includes(e.kind))]
  ]) {
    if (rows.length) sections.push('## ' + title + '\n' +
      rows.map(e => '- ' + link(e) + (step(e) ? ' — ' + step(e) : '')).join('\n'))
  }
  sections.push('## Plan scen')
  for (const [i, e] of (scenes.length ? scenes : [null]).entries()) {
    sections.push(`### ${i + 1}. ${e ? link(e) : '…'}
- **Następny krok** · ${e && step(e) || '…'}
- **Wynik** · …`)
  }
  sections.push('## Na sesji — co gracze widzieli\n- …', '## Decyzje graczy\n- …', '## Konsekwencje\n- …', '## Na następną sesję\n- …')
  return sections.join('\n\n')
}

export function planSession(ctx) {
  const entries = ctx.entries.filter(e => !e.deleted)
  const order = 1 + Math.max(0, ...entries.filter(e => e.kind === 'sesja').map(e => e.order || 0))
  const groups = [
    ['Proponowane sceny', entries.filter(e => e.kind === 'wydarzenie' && isOpen(e)).sort(byScene)],
    ['Wątki', entries.filter(e => e.kind === 'wątek')],
    ['Konsekwencje', entries.filter(e => e.kind === 'konsekwencja')],
    ['Przypięte', entries.filter(e => e.pinned && (e.kind !== 'wydarzenie' || isOpen(e)))]
  ]
  const scenes = [], cards = []
  const d = dialog('Zaplanuj sesję ' + order, `<div class="stack">
    <label>Cel sesji<input name="goal" autofocus placeholder="Co drużyna chce osiągnąć?"></label>
    <div class="pl-columns">
      <section>
        <div class="row"><select aria-label="Rodzaj materiału">
          ${groups.map(([name, list], i) => `<option value="${i}">${name} (${list.length})</option>`).join('')}
        </select><input type="search" aria-label="Szukaj w grupie" placeholder="Szukaj…"></div>
        <div class="pl-source"></div>
      </section>
      <section>
        <h3>Plan sesji</h3>
        <div class="pl-plan"></div>
      </section>
    </div>
    <footer class="row"><small>Szkic zapiszesz w edytorze.</small>
      <button class="primary" data-draft>Otwórz szkic ${icon('arrow-right')}</button></footer>
  </div>`)
  d.classList.add('pl-dialog')
  const group = d.querySelector('select'), search = d.querySelector('[type=search]')
  const source = d.querySelector('.pl-source'), plan = d.querySelector('.pl-plan')
  const bucket = e => e.kind === 'wydarzenie' ? scenes : cards
  const move = (action, symbol, label, disabled = false) =>
    `<button class="bare" data-move="${action}" title="${label}" aria-label="${label}" ${disabled ? 'disabled' : ''}>${icon(symbol)}</button>`
  function render() {
    const words = fold(search.value).trim().split(/\s+/)
    source.innerHTML = groups[group.value][1].map(e => {
      const text = fold([e.title, e.aliases, e.tags, e.status, step(e)].join(' '))
      if (!words.every(word => text.includes(word))) return ''
      const chosen = bucket(e).includes(e)
      const info = [categories[e.kind][2], e.status, clean(step(e) || e.date)].filter(Boolean).join(' · ')
      return `<button data-pick="${esc(e.id)}" aria-pressed="${chosen}">
        <span>${esc(e.title)}<small>${esc(info.slice(0, 130))}</small></span>${icon(chosen ? 'check' : 'plus')}</button>`
    }).join('') || '<p class="muted">Brak wpisów. Wybierz inną grupę lub zmień wyszukiwanie.</p>'
    const list = (items, isScene) => items.map((e, i) => `
      <div class="row" data-id="${esc(e.id)}">
        <span>${isScene ? (i + 1) + '. ' : ''}${esc(e.title)}</span>
        ${isScene ? move('up', 'arrow-up', 'Przesuń wyżej', !i) +
          move('down', 'arrow-down', 'Przesuń niżej', i === items.length - 1) : ''}
        ${move('remove', 'x', 'Usuń z planu')}
      </div>`).join('')
    plan.innerHTML = (list(scenes, true) || '<p class="muted">Dodaj sceny lub zostaw miejsce na improwizację.</p>') +
      (cards.length ? '<h3>Materiały</h3>' + list(cards, false) : '')
    icons()
  }
  group.value = String(Math.max(0, groups.findIndex(([, list]) => list.length)))
  group.onchange = () => { search.value = ''; source.scrollTop = 0; render() }
  search.oninput = () => { source.scrollTop = 0; render() }
  source.onclick = event => {
    const button = event.target.closest('[data-pick]')
    if (!button) return
    const e = ctx.index.byId.get(button.dataset.pick), items = bucket(e)
    const i = items.indexOf(e)
    if (i !== -1) items.splice(i, 1)
    else {
      const before = items === scenes ? items.findIndex(other => byScene(e, other) < 0) : -1
      items.splice(before < 0 ? items.length : before, 0, e)
    }
    render()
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
    render()
    const row = [...plan.querySelectorAll('[data-id]')].find(row => row.dataset.id === e.id)
    row?.querySelector(`[data-move="${action}"]:enabled, [data-move="remove"]`)?.focus()
  }
  d.querySelector('[data-draft]').onclick = () => {
    const body = draft(d.querySelector('[name=goal]').value.trim(), scenes, cards, ctx.index)
    d.close()
    ctx.create('sesja', { order, title: 'Sesja ' + order, body, related: [...scenes, ...cards].map(e => e.id) })
  }
  render()
  return d
}
