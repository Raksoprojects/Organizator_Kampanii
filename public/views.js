import { categories as cats,icon,esc,icons,byTitle,clean,excerpt as previewText } from './common.js'
import {fold} from './links.js'
import {panorama} from './panorama.js'
import {dateKey,confirmed,isOpen,timelineGroup,chapterOf,chapterName,approximate,chronologyKeys} from './dates.js'
import {parseDates} from './calendar-ki.js'
import {transferEvents} from './transfer.js'
import {overview} from './overview.js'
import {planSession} from './planner.js'
import {attachCards} from './screen-plan.js'
import {attachBoard} from './board-attach.js'

export const art=panorama()
const viewStates=new Map()
function viewState(scope,view,id=''){
  const key=JSON.stringify([scope,view,id])
  if(!viewStates.has(key))viewStates.set(key,{})
  return viewStates.get(key)
}
const pick=(entries,kind)=>entries.filter(e=>e.kind===kind)
const order=(a,b)=>(a.order||Infinity)-(b.order||Infinity)||byTitle(a,b)
const recent=(a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||String(b.updated||'').localeCompare(a.updated||'')||byTitle(a,b)
export function badge(e){
  if(e.kind==='wydarzenie'&&!e.status?.trim())return '<span class="badge">propozycja</span>'
  const tone=['aktywny','otwarty','rozegrana','rozegrane','zrealizowana'].includes(e.status)?'green':['zagrożenie','decyzja MG','nieuchronny','oczekująca'].includes(e.status)?'red':''
  return e.status&&e.status.length<=30?`<span class="badge ${tone}">${esc(e.status)}</span>`:''
}
const symbols=['flame','moon','swords','crown','feather','scroll-text','castle','compass']
function row(e,i,ctx){
  const description=clean(e.summary||e.next||e.date||e.notes||e.meta?.zrodlo||e.path||cats[e.kind][2])
  const sym=e.kind==='wątek'?symbols[i%symbols.length]:cats[e.kind][1]
  return `<button class="itemline" data-card="${e.id}">
    <span class="sigil s${i%4}">${icon(sym)}</span><span class="rowtext">
      <strong>${e.pinned?icon('pin'):''}${esc(e.title)}</strong><small>${esc(description.slice(0,200))}</small></span>
    ${badge(e)}${e.scope==='world'&&ctx.scope!=='world'?icon('globe'):''}${icon('chevron-right')}</button>`
}
const empty=(text,kind)=>`<div class="empty">${icon('feather')}<p>${esc(text)}</p>${kind?`<button data-new="${kind}">${icon('plus')} Dodaj wpis</button>`:''}</div>`
export function dashboard(el,ctx) {
  const {entries,scope,title}=ctx
  const saved=viewState(scope,'home')
  const world=scope==='world'
  const sessions=pick(entries,'sesja').filter(e=>e.order).sort(order)
  const last=sessions.filter(confirmed).at(-1)
  const pending=sessions.find(e=>timelineGroup(e)==='plany'&&e.order>(last?.order||0))
  const threads=pick(entries,'wątek').sort(recent)
  const active=threads.filter(e=>['aktywny','otwarty'].includes(e.status))
  const effects=pick(entries,'konsekwencja').filter(isOpen).sort(recent)
  const decision=threads.filter(e=>['decyzja MG','nieuchronny','zagrożenie'].includes(e.status))
  const pins=entries.filter(e=>e.pinned).sort(recent)
  const scenes=pick(entries,'wydarzenie').filter(e=>!confirmed(e)&&isOpen(e)).sort(order)
  const tabs=world?[['Ostatnie wpisy',entries.slice().sort(recent),'library'],['Przypięte',pins,'pins']]:[
    ['Aktywne',active,'threads'],['Do rozstrzygnięcia',[...effects,...decision],'effects'],['Przypięte',pins,'pins']]
  el.innerHTML=`<div class="hero"><div class="art">${art}</div>
    <div class="hero-copy"><div class="eyebrow"><span class="diamond"></span> ${world?'Wspólna baza':'Kampania'}<span class="ornament"></span></div>
    <h1>${esc(title)}</h1>
    <div class="facts row">${!world&&last?`<button data-card="${last.id}">${icon('book-open')} Sesja ${last.order}</button> <span>${icon('calendar-days')}${esc(last.date||'Bez daty')}</span>`:`<span>${icon('library')}${entries.length} wpisów</span>`}</div>
    </div></div>
    <div class="dashboard">
    <section class="panel ledger"><div class="box-title row"><h2>${icon(world?'library':'git-branch')}${world?'Baza świata':'Wątki i decyzje'}</h2><button class="bare" title="Dodaj wpis" data-new="${world?'notatka':'wątek'}">${icon('plus')}</button></div>
    <div class="tabbar">${tabs.map(([label,arr],i)=>`<button data-tab="${i}">${label}<span>${arr.length}</span></button>`).join('')}</div>
    <div class="tab-body"></div></section>
    <div class="stack"><section class="panel ledger"><div class="box-title row"><h2>${icon('history')}${world?'Ostatnie zmiany':'Sugerowany przebieg'}</h2>
    <button class="bare" data-new="${world?'notatka':'wydarzenie'}" title="Dodaj wpis">${icon('plus')}</button></div>
    <div class="mini-time">${(world?entries.filter(e=>e.updated).sort(recent):scenes).slice(0,4).map(e=>`<button data-card="${e.id}"><small>${esc(world?cats[e.kind][2]:clean(e.date)||'Data nieustalona')}</small><strong>${esc(e.title)}</strong></button>`).join('')||empty('Brak wpisów do wyświetlenia.')}</div>
    <button class="more" data-view="${world?'library':'timeline'}" ${world?'':'data-timeline="wydarzenie"'}>${world?'Przeglądaj bazę':'Pełna oś czasu'} ${icon('arrow-right')}</button></section>
    ${world?'':pending
      ?`<button class="session-plan panel" data-card="${esc(pending.id)}">${icon('notebook-pen')}<span>Wróć do planu sesji ${esc(pending.order)}</span>${icon('arrow-right')}</button>`
      :`<button class="session-plan panel" data-do="plan">${icon('notebook-pen')}<span>Zaplanuj sesję ${1+Math.max(0,...sessions.map(e=>e.order))}</span>${icon('plus')}</button>`}
    </div></div>`
  function select(num) {
    saved.tab=num
    el.querySelectorAll('[data-tab]').forEach((b,i)=>b.classList.toggle('selected',i===num))
    const [label,items,view]=tabs[num]
    el.querySelector('.tab-body').innerHTML=items.slice(0,7).map((e,i)=>row(e,i,ctx)).join('')+
      (items.length?`<button class="more" data-view="${view}">${view==='threads'?'Wszystkie wątki':view==='effects'?'Konsekwencje i decyzje':'Zobacz wszystkie'} ${icon('arrow-right')}</button>`:empty(label==='Przypięte'?'Przypnij kartę, aby mieć ją pod ręką.':'Nie ma tu jeszcze wpisów.',num===0?(world?'notatka':'wątek'):null))
    icons()
  }
  el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>select(Number(b.dataset.tab)))
  select(tabs[saved.tab]?saved.tab:0)
}
export function lookup(entries,query,bodies) {
  const words=fold(query).trim().split(/\s+/).filter(Boolean)
  if(!words.length) return entries
  const hits=[]
  for(const entry of entries){
    const t=fold(entry.title)
    const keys=fold([t,...entry.aliases,...entry.tags,entry.kind,entry.status,entry.date,entry.lane,entry.era,chapterOf(entry)?chapterName(chapterOf(entry)):''].join(' '))
    let level=0
    if(!words.every(w=>keys.includes(w))){
      if(!bodies)continue
      const all=keys+' '+bodies.get(entry.id)
      if(!words.every(w=>all.includes(w)))continue
      level=3
    }else if(!t.startsWith(words[0]))level=t.includes(words[0])?1:2
    hits.push({level,entry})
  }
  return hits.sort((a,b)=>a.level-b.level).map(h=>h.entry)
}
export function catalogue(el,ctx,view,id) {
  const {entries,trash=[],bodies}=ctx
  const saved=viewState(ctx.scope,view,id)
  const cfg={
    threads:['Wątki fabularne','wątek',pick(entries,'wątek')],
    effects:['Konsekwencje i decyzje','konsekwencja',entries.filter(e=>e.kind==='konsekwencja'||(e.kind==='wątek'&&['decyzja MG','nieuchronny','zagrożenie'].includes(e.status)))],
    sessions:['Sesje','sesja',pick(entries,'sesja').sort((a,b)=>b.order-a.order)],
    pins:['Przypięte',null,entries.filter(e=>e.pinned)],
    library:['Biblioteka',id||'notatka',entries],
    trash:['Kosz',null,trash.slice()]
  }
  const [title,kind,items]=cfg[view]
  const many=['library','pins','trash'].includes(view)
  if(!['sessions','library'].includes(view))items.sort(recent)
  const kinds=Object.keys(cats).filter(k=>items.some(e=>e.kind===k))
  const statusOf=e=>e.status?.trim()||''
  const statuses=[...new Set(items.map(statusOf).filter(s=>s.length<32))].sort()
  el.innerHTML=`<div class="view-head"><h1>${title}</h1>${view==='library'?`<button data-view="collections">${icon('list-tree')} Spis treści</button>`:''}${kind?`<button class="primary" data-new="${esc(kind)}">${icon('plus')} Dodaj wpis</button>`:''}</div>
   <div class="filters"><input type="search" placeholder="Filtruj wpisy…" aria-label="Filtruj wpisy">
   ${many?`<select aria-label="Rodzaj"><option value="">Wszystkie rodzaje</option>${kinds.map(k=>`<option value="${k}">${cats[k][0]} (${pick(items,k).length})</option>`).join('')}</select>`:''}
   <select aria-label="Status" class="statuses"><option value="">Każdy status</option>${statuses.map(s=>`<option>${esc(s||'Bez statusu')}</option>`).join('')}</select></div>
   <div class="count muted"></div><div class="panel results"></div>`
  const search=el.querySelector('input'),status=el.querySelector('.statuses'),type=many?el.querySelector('select'):null
  search.value=saved.search??''
  const initialKind=saved.kind??id
  if(type&&kinds.includes(initialKind))type.value=initialKind
  // Brak statusu ('') i dowolny status (undefined) to dwa różne filtry.
  const matchesKind=e=>!type?.value||e.kind===type.value
  if(saved.status!==undefined&&items.some(e=>matchesKind(e)&&statusOf(e)===saved.status)){
    status.selectedIndex=statuses.indexOf(saved.status)+1
  }
  function draw(limit=50){
    const selectedStatus=statuses[status.selectedIndex-1]
    Object.assign(saved,{search:search.value,kind:type?.value,status:selectedStatus,limit})
    if(view==='library')el.querySelector('[data-new]').dataset.new=type.value||'notatka'
    const filtered=lookup(items.filter(e=>matchesKind(e)&&(selectedStatus===undefined||statusOf(e)===selectedStatus)),search.value,bodies)
    el.querySelector('.count').textContent='Liczba wpisów · '+filtered.length
    el.querySelector('.results').innerHTML=filtered.slice(0,limit).map((e,i)=>view==='trash'?`<div class="row restore"><strong>${esc(e.title)}</strong><button data-restore="${e.id}">${icon('undo-2')} Przywróć</button></div>`:row(e,i,ctx)).join('')||empty(view==='trash'&&!items.length?'Kosz jest pusty.':'Brak pasujących wpisów.')
    if(filtered.length>limit){
      el.querySelector('.results').insertAdjacentHTML('beforeend',`<button class="more" data-more>Pokaż kolejne ${icon('chevron-down')}</button>`)
      el.querySelector('[data-more]').onclick=()=>draw(limit+50)
    }
    icons()
  }
  el.querySelector('.filters').oninput=()=>draw()
  draw(saved.limit)
}
function matchesTimeline(e,filter){
  if(!filter)return true
  if(filter==='important')return e.important
  if(filter==='estimated')return approximate(e)
  if(filter==='exact')return !approximate(e)&&dateKey(e)
  if(filter==='unsorted')return !e.order
  if(filter==='sesja'||filter==='wydarzenie')return e.kind===filter
  if(!e.status?.trim())return filter==='unknown'
  return filter===(isOpen(e)?'open':'closed')
}
function manualOrder(a,b){
  if(a.kind!==b.kind)return a.kind==='sesja'?-1:1
  return order(a,b)
}
function sceneButtons(arr,i){
  const entry=arr[i]
  function button(action,symbol,label,disabled=false){
    const title=esc(label+' · '+entry.title)
    return `<button class="bare" data-move="${action}" data-index="${i}" title="${title}" aria-label="${title}" ${disabled?'disabled':''}>${icon(symbol)}</button>`
  }
  if(!entry.order)return button('append','list-plus','Dodaj na koniec osi czasu')
  return button('before','arrow-up','Przesuń scenę w górę',!i)+button('after','arrow-down','Przesuń scenę w dół',!arr[i+1]?.order)
}
function insertionMenu(ctx,events,anchor,position){
  const pool=events.filter(e=>e.id!==anchor.id)
  const menu=ctx.dialog('Wstaw wydarzenie',`<div class="tl-choose stack">
    <select aria-label="Położenie" data-position><option value="before">Przed wydarzeniem</option><option value="after">Po wydarzeniu</option></select>
    <strong>${esc(anchor.title)}</strong>
    <button class="primary" data-create-scene>${icon('plus')} Utwórz nowe wydarzenie</button>
    ${pool.length?`<label>Przenieś istniejące wydarzenie<input type="search" placeholder="Szukaj po nazwie lub dacie…"></label>
    <div class="tl-options"></div>`:''}
    <p class="error" role="alert"></p></div>`)
  const side=menu.querySelector('[data-position]')
  side.value=position
  menu.querySelector('[data-create-scene]').onclick=()=>{
    menu.close()
    ctx.insert(anchor,side.value)
  }
  if(!pool.length)return
  const search=menu.querySelector('input'),options=menu.querySelector('.tl-options')
  let hits
  function show(limit=40){
    hits=lookup(pool,search.value)
    options.innerHTML=hits.slice(0,limit).map((e,i)=>`<button data-place="${i}"><strong>${esc(e.title)}</strong>
      <small>${e.order?'Pozycja '+esc(e.order):'Bez pozycji'}${e.date?' · '+esc(clean(e.date)):''}</small></button>`).join('')||
      '<p class="muted">Brak pasujących wydarzeń.</p>'
    if(hits.length>limit){
      options.insertAdjacentHTML('beforeend','<button data-more>Pokaż kolejne</button>')
      options.querySelector('[data-more]').onclick=()=>show(limit+40)
    }
  }
  search.oninput=()=>{show();options.scrollTop=0}
  options.onclick=async ev=>{
    const button=ev.target.closest('[data-place]')
    if(!button||menu.hasAttribute('aria-busy'))return
    const form=menu.querySelector('.tl-choose')
    form.inert=true
    menu.setAttribute('aria-busy','true')
    try{
      await ctx.place(hits[Number(button.dataset.place)],anchor,side.value)
      menu.close()
    }catch(error){
      menu.querySelector('.error').textContent=error.message
    }finally{
      menu.removeAttribute('aria-busy')
      form.inert=false
    }
  }
  show()
}
function scenePreview(entry,index,range){
  const links=new Set(index?.links.get(entry.id))
  for(const key of index?.backlinks.get(entry.id)||[])links.add(key)
  const connected=[]
  for(const key of links){
    const target=index?.byId.get(key)
    if(target)connected.push(`<button data-card="${esc(target.id)}">${icon(cats[target.kind][1])}<span>${esc(target.title)}</span></button>`)
    if(connected.length===6)break
  }
  const excerpt=previewText(entry.next?{...entry,summary:entry.next}:entry)
  return `<button class="tl-open" data-card="${esc(entry.id)}">
    <small>${esc(clean(entry.date||entry.realDate||'Brak daty'))}</small>
    <strong>${esc(entry.title)}</strong>
    ${excerpt?`<span>${esc(excerpt.slice(0,240))}${excerpt.length>240?'…':''}</span>`:''}
    <b>Otwórz kartę ${icon('arrow-up-right')}</b></button>
    <div class="tl-actions">
      <button class="tl-bookmark" data-bookmark>${icon('bookmark')}<span></span></button>
      ${range?`<button data-calendar>${icon('calendar-days')}<span>Pokaż w kalendarzu</span></button>`:''}
    </div>
    <div class="tl-related"><small>Powiązania · ${links.size}</small>
    ${connected.join('')||'<p class="muted">Brak powiązanych wpisów.</p>'}
    ${links.size>connected.length?`<button data-card="${esc(entry.id)}">Zobacz wszystkie powiązania</button>`:''}</div>`
}
function slot(i,position){
  const label=position==='before'?'Wstaw przed pierwszym wydarzeniem':'Wstaw po wydarzeniu'
  return `<div class="tl-slot"><button data-insert="${position}" data-index="${i}" title="${label}" aria-label="${label}">
    <span aria-hidden="true">+</span> Wstaw</button></div>`
}
function sceneRow(entries,i,movable,checked){
  const e=entries[i],ordered=movable&&e.order
  const type=e.kind==='sesja'?'Sesja':e.kind==='wydarzenie'&&confirmed(e)?'Wydarzenie':'Pozycja'
  const label=e.order?type+' '+e.order:type==='Pozycja'?'Bez pozycji':type+' bez numeru'
  const details=previewText({meta:e.meta,body:String(e.summary||e.next||e.meta?.rozdzial||e.notes||'')}).slice(0,130)
  const state=confirmed(e)&&e.kind==='wydarzenie'?'':badge(e)
  const where=[e.kind==='wydarzenie'?e.lane:label,chapterOf(e)&&!confirmed(e)?chapterName(chapterOf(e)):'',approximate(e)?'przybliżenie':''].filter(Boolean).join(' · ')
  const date=clean(e.date||e.realDate||'Brak daty')
  return `${ordered&&!i?slot(i,'before'):''}<div class="moment${e.important?' major':''}">
    <button data-point="${i}" tabindex="-1" aria-label="Podgląd · ${esc(e.title)}" title="Pokaż podgląd"></button>
    <div class="panel">
      <button data-card="${esc(e.id)}"><small>${e.important?'★ ':''}${esc([where,date].filter(Boolean).join(' · '))}</small>
      <strong>${esc(e.title)}</strong>${details?`<small>${esc(details)}</small>`:''}</button>
      ${state}${e.kind==='wydarzenie'?`<input type="checkbox" data-mark="${esc(e.id)}" aria-label="Zaznacz · ${esc(e.title)}" ${checked?'checked':''}>`:''}${movable?sceneButtons(entries,i):''}<button class="bare" data-edit="${esc(e.id)}" aria-label="Edytuj kolejność i datę" title="Edytuj kolejność i datę">${icon('pencil')}</button>
    </div></div>${ordered?slot(i,'after'):''}`
}
export function timeline(el,ctx,linked){
  const connections=linked&&new Set([...ctx.index.links.get(linked.id),...ctx.index.backlinks.get(linked.id)])
  const available=connections?ctx.entries.filter(e=>connections.has(e.id)):ctx.entries
  const relation=linked?{related:[linked.id]}:{}
  const viewKey=linked?'timeline:'+linked.id:'timeline'
  const modes={historia:'Historia świata',sesja:'Kronika',wydarzenie:'Sugerowany przebieg',plany:'Plany sesji'}
  const selection=viewState(ctx.scope,viewKey)
  const background=linked?[]:ctx.entries.filter(e=>e.tags?.includes('tło-mg'))
  el.innerHTML=`<div class="view-head tl-head"><h1>Oś czasu</h1><div class="row">
    <button data-return-bookmark hidden>${icon('bookmark')} Wróć do zakładki</button>
    <button data-history="sesja">${icon('book-open')} Dodaj rozegraną sesję</button>
    <button class="primary" data-history="wydarzenie" title="Dodaj potwierdzone wydarzenie">${icon('plus')} Dodaj fakt</button>
    <button class="primary" data-new="wydarzenie">${icon('plus')} Dodaj wpis</button></div></div>
    ${background.length?`<div class="row tl-background">${icon('book-lock')} Tło MG ${background.map(e=>`<button data-card="${esc(e.id)}">${esc(e.title)}</button>`).join('')}</div>`:''}
    ${linked?`<div class="row tl-background" data-linked>${icon('link-2')} Powiązane z kartą
      <button data-card="${esc(linked.id)}">${esc(linked.title)}</button>
      <button data-view="timeline">${icon('x')} Pełna oś czasu</button></div>`:''}
    <div class="tabbar modes tl-modes">${Object.entries(modes).map(([k,label])=>`<button data-mode="${k}">${label}</button>`).join('')}</div>
    <div class="filters tl-filters"><input type="search" placeholder="Szukaj wydarzenia lub daty…" aria-label="Szukaj sceny lub daty">
    <select aria-label="Stan"></select>
    <select aria-label="Sortowanie" data-sort><option value="manual">Kolejność ręczna</option><option value="date">Według daty</option></select></div>
    <div class="tl-refine row">
      <select aria-label="Epoka lub rozdział" data-period></select><select aria-label="Tor wydarzeń" data-lane></select>
      <button data-clear-filters>Wyczyść filtry</button><button data-latest>${icon('arrow-down-to-line')} Do końca</button>
    </div>
    <p class="muted" data-move-hint hidden></p>
    <div class="tl-overview" hidden></div>
    <div class="tl-shell">
      <nav class="tl-nav" aria-label="Nawigacja po osi czasu">
        <div class="tl-selection row" hidden>
          <strong aria-live="polite"><span>Wybrane · </span><b></b></strong>
          <button data-to-board title="Dodaj na tablicę" aria-label="Dodaj na tablicę">${icon('waypoints')}<span>Na tablicę</span></button>
          <button data-to-screen title="Dodaj na ekran MG" aria-label="Dodaj na ekran MG">${icon('panels-top-left')}<span>Na ekran MG</span></button>
          <button data-plan-selection title="Zaplanuj sesję z wybranymi wpisami" aria-label="Nowy plan sesji z wybranymi wpisami">${icon('notebook-pen')}<span>Nowy plan</span></button>
          <button class="primary" data-transfer></button>
          <button data-unmark aria-label="Usuń zaznaczenie" title="Usuń zaznaczenie">${icon('x')}</button>
        </div>
        <button data-step="-1" title="Poprzedni wpis (↑)" aria-label="Poprzedni wpis">${icon('chevron-up')}</button>
        <button data-step="1" title="Następny wpis (↓)" aria-label="Następny wpis">${icon('chevron-down')}</button>
        <button data-jump title="Przejdź do bieżącego wpisu"><small></small><span></span></button>
        <button data-preview aria-label="Podgląd wpisu" aria-expanded="false" aria-controls="tl-preview" title="Podgląd wpisu">${icon('eye')}</button>
        <button data-filter title="Wróć do filtrów" aria-label="Wróć do filtrów">${icon('list-filter')}</button>
      </nav>
      <div class="tl-columns"><div class="timeline"></div><aside class="tl-preview panel" id="tl-preview" aria-label="Podgląd wpisu"></aside></div>
    </div>`
  const find=s=>el.querySelector(s)
  const root=find('.tl-shell'),list=find('.timeline'),search=find('input'),state=find('select'),sort=find('[data-sort]')
  const preview=find('.tl-preview'),nav=find('.tl-nav'),toggle=find('[data-preview]'),hint=find('[data-move-hint]')
  const period=find('[data-period]'),lane=find('[data-lane]'),selectionBar=find('.tl-selection')
  const marked=new Set()
  let highlight=()=>{}
  function updateSelection(){
    selectionBar.hidden=!marked.size
    selectionBar.querySelector('strong b').textContent=marked.size
    selectionBar.querySelector('strong').setAttribute('aria-label','Wybrane wpisy · '+marked.size)
    find('[data-plan-selection]').hidden=ctx.scope==='world'
    find('[data-plan-selection]').disabled=ctx.entries.some(e=>marked.has(e.id)&&!confirmed(e)&&!isOpen(e))
    find('[data-to-screen]').hidden=ctx.scope==='world'
    find('[data-to-screen]').disabled=find('[data-plan-selection]').disabled
    find('[data-transfer]').textContent=mode==='historia'?'Cofnij do propozycji':'Przenieś do historii'
  }
  list.onchange=ev=>{
    const box=ev.target.closest('[data-mark]')
    if(!box)return
    if(box.checked)marked.add(box.dataset.mark)
    else marked.delete(box.dataset.mark)
    updateSelection()
  }
  const sorting=()=>sort.value==='date'?chronologically:sort.value==='chapter'?byChapter:manualOrder
  const chosen=()=>ctx.entries.filter(e=>marked.has(e.id)).sort(sorting())
  find('[data-transfer]').onclick=()=>transferEvents(ctx,chosen())
  find('[data-plan-selection]').onclick=()=>planSession(ctx,chosen())
  find('[data-to-screen]').onclick=()=>attachCards(ctx,chosen())
  find('[data-to-board]').onclick=()=>attachBoard(ctx,chosen())
  find('[data-unmark]').onclick=()=>{
    marked.clear()
    list.querySelectorAll('[data-mark]').forEach(box=>box.checked=false)
    updateSelection()
  }
  const periodOf=e=>mode==='wydarzenie'?chapterName(chapterOf(e)):e.era||'Bez epoki'
  const byChapter=(a,b)=>((chapterOf(a)||Infinity)-(chapterOf(b)||Infinity))||manualOrder(a,b)
  const populate=(sel,label,values,savedValue)=>{
    const items=[...new Set(values.filter(Boolean))]
    sel.innerHTML=`<option value="">${label}</option>`+items.map(v=>`<option>${esc(v)}</option>`).join('')
    sel.hidden=!items.length
    sel.value=items.includes(savedValue)?savedValue:''
  }
  let keys
  const dateOf=e=>keys.get(e)
  function chronologically(a,b){
    const x=dateOf(a),y=dateOf(b)
    if(x===y)return manualOrder(a,b)
    if(!x||!y)return x?-1:1
    return x>y?1:-1
  }
  let mode,saved
  let entries=[],nodes=[],active=-1,movable=false,moving=false
  const bookmarkKey='timeline-bookmark:'+ctx.scope
  const returnButton=find('[data-return-bookmark]')
  let bookmark
  function showBookmark(){
    const button=preview.querySelector('[data-bookmark]')
    if(!button)return
    const current=entries[active]?.id===bookmark?.id
    button.setAttribute('aria-pressed',String(current))
    button.querySelector('span').textContent=current?'Usuń zakładkę':'Zapamiętaj miejsce'
    button.title=current?'Usuń zakładkę na tym urządzeniu':bookmark?'Zastąp zakładkę „'+bookmark.title+'”':'Zapisz zakładkę na tym urządzeniu'
  }
  function readBookmark(){
    bookmark=null
    try{
      const id=window.localStorage.getItem(bookmarkKey)
      const entry=id&&ctx.index.byId.get(id)
      if(entry&&!entry.deleted&&Object.hasOwn(modes,timelineGroup(entry)))bookmark=entry
      // Inna karta mogła zapisać zakładkę do wpisu, którego jeszcze nie wczytaliśmy.
    }catch{} // Oś działa również z zablokowaną pamięcią przeglądarki.
    returnButton.hidden=!bookmark
    returnButton.title=bookmark?modes[timelineGroup(bookmark)]+' · '+bookmark.title:''
    showBookmark()
  }
  readBookmark()
  preview.onclick=ev=>{
    if(!ev.target.closest('[data-bookmark]')||!entries[active])return
    const id=entries[active].id
    const remove=id===bookmark?.id
    try{
      if(remove)window.localStorage.removeItem(bookmarkKey)
      else window.localStorage.setItem(bookmarkKey,id)
    }catch{return ctx.toast('Przeglądarka zablokowała zapis zakładki.')}
    readBookmark()
    ctx.toast(remove?'Usunięto zakładkę.':'Zapamiętano miejsce na tym urządzeniu.')
  }
  returnButton.onclick=()=>{
    readBookmark()
    if(bookmark)ctx.go('timeline',bookmark.id)
    else ctx.toast('Zakładka nie jest już dostępna.')
  }
  function bookmarkChanged(ev){
    if(ev.key===bookmarkKey||ev.key===null)readBookmark()
  }
  function activate(key){
    mode=selection.mode=Object.hasOwn(modes,key)?key:'historia'
    marked.clear()
    updateSelection()
    saved=viewState(ctx.scope,viewKey,mode)
    const relevant=available.filter(e=>timelineGroup(e)===mode)
    keys=chronologyKeys(ctx.entries.filter(e=>timelineGroup(e)===mode).sort(manualOrder))
    const isEvents=mode==='historia'||mode==='wydarzenie'
    populate(period,mode==='historia'?'Wszystkie epoki':'Wszystkie rozdziały',isEvents?relevant.slice().sort(mode==='historia'?manualOrder:byChapter).map(periodOf):[],saved.period)
    populate(lane,'Wszystkie tory',isEvents?relevant.map(e=>e.lane).sort():[],saved.lane)
    sort.innerHTML='<option value="manual">Kolejność ręczna</option><option value="date">Według daty</option>'+(mode==='wydarzenie'?'<option value="chapter">Według rozdziału</option>':'')
    search.value=saved.search??''
    state.hidden=!isEvents
    state.innerHTML='<option value="">Wszystkie</option>'+(mode==='historia'
      ?'<option value="important">Przełomowe</option><option value="estimated">Datowanie przybliżone</option><option value="exact">Daty ustalone</option>'
      :'<option value="open">Otwarte i planowane</option><option value="closed">Odłożone i zakończone</option><option value="unknown">Bez statusu</option>')+
      '<option value="unsorted">Bez kolejności</option>'
    state.value=saved.filter??''
    sort.value=saved.sort??(mode==='wydarzenie'&&relevant.some(e=>chapterOf(e)&&!e.order)?'chapter':'manual')
    el.querySelectorAll('[data-mode]').forEach(b=>{
      b.classList.toggle('selected',b.dataset.mode===mode)
      b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
    })
    find('[data-history="sesja"]').hidden=mode!=='sesja'
    find('[data-history="wydarzenie"]').hidden=mode!=='historia'
    const add=find('.tl-head [data-new]')
    add.hidden=!['wydarzenie','plany'].includes(mode)
    add.dataset.new=mode==='plany'?'sesja':mode
    render()
  }
  function render(){
    Object.assign(saved,{search:search.value,filter:state.value,sort:sort.value,period:period.value,lane:lane.value})
    const byDate=sort.value==='date'
    const isEvents=['historia','wydarzenie'].includes(mode)
    const filtered=state.value||search.value.trim()||period.value||lane.value
    find('[data-clear-filters]').hidden=!filtered
    movable=isEvents&&sort.value==='manual'&&!filtered&&!linked
    hint.hidden=!isEvents
    hint.textContent=mode==='historia'?'Historia obejmuje potwierdzone wydarzenia. Zaznacz wpis, aby cofnąć go do propozycji.':'Zaznacz sceny, które już się wydarzyły, aby przenieść je do historii.'
    if(!movable&&isEvents)hint.textContent+=' Wstawianie między wpisami działa na pełnej osi w kolejności ręcznej bez filtrów.'
    const source=available.filter(e=>timelineGroup(e)===mode&&matchesTimeline(e,state.value)&&(!period.value||periodOf(e)===period.value)&&(!lane.value||e.lane===lane.value))
    entries=lookup(source,search.value,ctx.bodies).sort(sorting())
    find('[data-latest]').disabled=!entries.length
    let unplaced=false
    list.innerHTML=entries.map((e,i)=>{
      let section=''
      if(mode==='wydarzenie'&&!e.order&&!chapterOf(e)&&!isOpen(e)){
        if(!i||entries[i-1].order||chapterOf(entries[i-1])||isOpen(entries[i-1]))section='<h2>Odłożone warianty</h2>'
      }else if(sort.value==='chapter'||mode==='historia'&&e.era||mode==='wydarzenie'&&!byDate&&chapterOf(e)){
        if(!i||periodOf(e)!==periodOf(entries[i-1]))section=`<h2>${esc(periodOf(e))}</h2>`
      }else if(mode==='sesja'&&!byDate){
        if(!i)section='<h2>Rozegrane sesje</h2>'
      }else if(!unplaced&&!(byDate?dateOf(e):e.order)){
        unplaced=true
        section=byDate?'<h2>Bez rozpoznanej daty</h2>':'<h2>Bez ustalonej kolejności</h2>'
      }
      return section+sceneRow(entries,i,movable,marked.has(e.id))
    }).join('')||empty(linked?'Brak pasujących wpisów powiązanych z kartą „'+esc(linked.title)+'”.':mode==='sesja'&&!search.value&&!state.value
      ?'Tu pojawią się rozegrane sesje. Wydarzenia znajdziesz w historii świata.'
      :'Nie ma tu jeszcze pasujących wpisów.')
    nodes=list.querySelectorAll('.moment')
    highlight=overview(find('.tl-overview'),entries,mode,jump)
    nav.hidden=preview.hidden=!entries.length
    active=-1
    if(entries.length)select(Math.max(0,entries.findIndex(e=>e.id===saved.current)))
    else preview.replaceChildren()
    window.lucide.createIcons({root:el})
  }
  function select(i){
    if(i===active||!entries[i])return
    if(active>=0){
      const old=nodes[active].querySelector('[data-point]')
      old.removeAttribute('aria-current')
      old.tabIndex=-1
    }
    active=i
    highlight(i)
    saved.current=entries[i].id
    const point=nodes[i].querySelector('[data-point]')
    point.setAttribute('aria-current','step')
    point.tabIndex=0
    nav.querySelector('[data-step="-1"]').disabled=i===0
    nav.querySelector('[data-step="1"]').disabled=i===entries.length-1
    nav.querySelector('small').textContent=`${i+1} / ${entries.length}`
    nav.querySelector('[data-jump] span').textContent=entries[i].title
    const range=(confirmed(entries[i])||isOpen(entries[i]))&&parseDates(entries[i])
    preview.innerHTML=scenePreview(entries[i],ctx.index,range)
    if(range)preview.querySelector('[data-calendar]').onclick=()=>ctx.go('calendar',String(range.start))
    showBookmark()
    preview.scrollTop=0
    window.lucide.createIcons({root:preview})
  }
  function expand(show){
    preview.classList.toggle('is-open',show)
    toggle.setAttribute('aria-expanded',String(show))
  }
  function topSpace(){
    return nav.offsetHeight+(toggle.offsetWidth?preview.offsetHeight:0)+12
  }
  let jumpY
  function jump(i){
    if(!nodes[i])return
    select(i)
    const node=nodes[i]
    node.querySelector('[data-point]').focus({preventScroll:true})
    if(node.offsetHeight)window.scrollBy(0,node.getBoundingClientRect().top-topSpace())
    jumpY=window.scrollY
  }
  nav.onclick=ev=>{
    const button=ev.target.closest('button')
    if(!button||selectionBar.contains(button))return
    if(button===toggle)expand(!preview.classList.contains('is-open'))
    else if(button.hasAttribute('data-filter')){
      search.focus({preventScroll:true})
      el.scrollIntoView?.({block:'start'})
    }else jump(active+Number(button.dataset.step||0))
  }
  root.onkeydown=ev=>{
    if(ev.altKey||ev.ctrlKey||ev.metaKey||!ev.target.closest('.tl-nav,[data-point],.moment [data-card]'))return
    const focused=ev.target.closest('.moment')?.querySelector('[data-point]')
    const i=focused?Number(focused.dataset.point):active
    const target={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:entries.length-1}[ev.key]
    if(typeof target==='number'){ev.preventDefault();jump(target)}
  }
  list.onclick=async event=>{
    const button=event.target.closest('button')
    if(!button||button.disabled)return
    if(button.hasAttribute('data-point')){
      expand(true)
      jump(Number(button.dataset.point))
      return
    }
    if(!movable||moving||marked.size||state.value||search.value.trim()||sort.value!=='manual')return
    const i=Number(button.dataset.index)
    if(button.dataset.insert)return insertionMenu(ctx,entries,entries[i],button.dataset.insert)
    const position=button.dataset.move
    if(!position)return
    const neighbor=position==='append'?null:entries[i+(position==='before'?-1:1)]
    moving=true
    list.setAttribute('aria-busy','true')
    try{
      await ctx.reorder(entries[i],neighbor,position)
    }catch(error){ctx.toast(error.message)}
    finally{
      moving=false
      list.removeAttribute('aria-busy')
    }
  }
  // Czytamy położenie tylko kilku wierszy i odświeżamy podgląd dopiero po zmianie sceny.
  let frame
  function follow(){
    frame=null
    if(!root.isConnected||!nodes.length||window.scrollY===jumpY)return
    jumpY=undefined
    const line=topSpace()+52
    let lo=0,hi=nodes.length
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(nodes[mid].getBoundingClientRect().top<=line)lo=mid+1
      else hi=mid
    }
    const page=el.ownerDocument.documentElement
    const atEnd=page.scrollHeight>window.innerHeight&&window.scrollY+window.innerHeight>=page.scrollHeight-2
    select(atEnd?nodes.length-1:Math.max(0,lo-1))
  }
  function schedule(){
    if(frame!=null)return
    if(window.requestAnimationFrame)frame=window.requestAnimationFrame(follow)
    else follow()
  }
  if(el.isConnected){
    window.addEventListener('scroll',schedule,{passive:true})
    window.addEventListener('storage',bookmarkChanged)
    const watcher=new window.MutationObserver(()=>{
      if(root.isConnected)return
      watcher.disconnect()
      window.removeEventListener('scroll',schedule)
      window.removeEventListener('storage',bookmarkChanged)
      if(frame!=null)window.cancelAnimationFrame(frame)
    })
    watcher.observe(el,{childList:true})
    if(el.parentNode)watcher.observe(el.parentNode,{childList:true})
    const app=el.closest('#app')
    if(app)watcher.observe(app,{childList:true})
  }
  el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>activate(b.dataset.mode))
  find('[data-history="sesja"]').onclick=()=>ctx.create('sesja',{status:'rozegrana',...relation})
  find('[data-history="wydarzenie"]').onclick=()=>ctx.create('wydarzenie',{
    status:'potwierdzone',era:period.value==='Bez epoki'?'':period.value,lane:lane.value,...relation
  })
  find('.tl-head [data-new]').onclick=event=>{
    event.stopPropagation()
    if(mode==='plany')return ctx.create('sesja',relation)
    if(mode!=='wydarzenie')return
    const anchor=ctx.entries.find(e=>timelineGroup(e)===mode&&periodOf(e)===period.value)
    ctx.create('wydarzenie',{status:'planowane',chapter:anchor?chapterOf(anchor):0,lane:lane.value,...relation})
  }
  find('.filters').oninput=render
  period.onchange=lane.onchange=render
  find('[data-clear-filters]').onclick=()=>{search.value=state.value=period.value=lane.value='';render()}
  find('[data-latest]').onclick=()=>jump(entries.length-1)
  activate(ctx.timelineMode??selection.mode)
  if(ctx.timelineFocus){
    search.value=state.value=period.value=lane.value=''
    sort.value='manual'
    render()
    const focus=entries.findIndex(e=>e.id===ctx.timelineFocus)
    if(focus>=0){
      select(focus)
      window.requestAnimationFrame?.(()=>{if(root.isConnected)jump(focus)})
    }
  }
}
