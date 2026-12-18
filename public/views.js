import { categories as cats,icon,esc,icons,byTitle,clean } from './common.js'
import {fold} from './links.js'
import {panorama} from './panorama.js'

export const art=panorama()
const viewStates=new Map()
function viewState(scope,view,id=''){
  const key=JSON.stringify([scope,view,id])
  if(!viewStates.has(key))viewStates.set(key,{})
  return viewStates.get(key)
}
const pick=(entries,kind)=>entries.filter(e=>e.kind===kind)
const closedStatuses=new Set(['zakończony','zamknięty','zrealizowana','rozwiązana','rozstrzygnięta','odrzucona','rozegrana','rozegrane','zakończona','zakończone','odwołane','odwołana','odwołany'])
const isOpen=e=>!closedStatuses.has(e.status?.trim().toLowerCase())
const order=(a,b)=>(a.order||Infinity)-(b.order||Infinity)||byTitle(a,b)
const recent=(a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||String(b.updated||'').localeCompare(a.updated||'')||byTitle(a,b)
export function badge(e){
  const tone=['aktywny','otwarty','rozegrana','rozegrane','zrealizowana'].includes(e.status)?'green':['zagrożenie','decyzja MG','nieuchronny','oczekująca'].includes(e.status)?'red':''
  return e.status&&e.status.length<=30?`<span class="badge ${tone}">${esc(e.status)}</span>`:''
}
const symbols=['flame','moon','swords','crown','feather','scroll-text','castle','compass']
function row(e,i,ctx){
  const description=clean(e.next||e.date||e.notes||e.meta?.zrodlo||e.path||cats[e.kind][2])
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
  const last=sessions.filter(e=>e.status==='rozegrana').at(-1)||sessions.at(-1)
  const threads=pick(entries,'wątek').sort(recent)
  const active=threads.filter(e=>['aktywny','otwarty'].includes(e.status))
  const effects=pick(entries,'konsekwencja').filter(isOpen).sort(recent)
  const decision=threads.filter(e=>['decyzja MG','nieuchronny','zagrożenie'].includes(e.status))
  const pins=entries.filter(e=>e.pinned).sort(recent)
  const scenes=pick(entries,'wydarzenie').filter(isOpen).sort(order)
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
    <div class="stack"><section class="panel ledger"><div class="box-title row"><h2>${icon('history')}${world?'Ostatnie zmiany':'Kolejność scen'}</h2>
    <button class="bare" data-new="${world?'notatka':'wydarzenie'}" title="Dodaj wpis">${icon('plus')}</button></div>
    <div class="mini-time">${(world?entries.filter(e=>e.updated).sort(recent):scenes).slice(0,4).map(e=>`<button data-card="${e.id}"><small>${esc(world?cats[e.kind][2]:e.date||'Data nieustalona')}</small><strong>${esc(e.title)}</strong></button>`).join('')||empty('Brak wpisów do wyświetlenia.')}</div>
    <button class="more" data-view="${world?'library':'timeline'}">${world?'Przeglądaj bazę':'Pełna oś czasu'} ${icon('arrow-right')}</button></section>
    ${world?'':`<button class="session-plan panel" data-do="plan">${icon('notebook-pen')}<span>Zaplanuj sesję ${1+Math.max(0,...sessions.map(e=>e.order))}</span>${icon('plus')}</button>`}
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
    const keys=fold([t,...entry.aliases,...entry.tags,entry.kind,entry.status,entry.date].join(' '))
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
  el.innerHTML=`<div class="view-head"><h1>${title}</h1>${kind?`<button class="primary" data-new="${esc(kind)}">${icon('plus')} Dodaj wpis</button>`:''}</div>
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
  if(filter==='unsorted')return !e.order
  if(!e.status?.trim())return filter==='unknown'
  return filter===(isOpen(e)?'open':'closed')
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
export function timeline(el,ctx){
  const modes=['wydarzenie','sesja','konsekwencja']
  const saved=viewState(ctx.scope,'timeline')
  el.innerHTML=`<div class="view-head"><h1>Oś czasu</h1><button class="primary" data-new="wydarzenie">${icon('plus')} Dodaj wpis</button></div>
    <div class="tabbar modes">${modes.map(k=>`<button data-mode="${k}">${cats[k][0]}</button>`).join('')}</div>
    <div class="filters"><input type="search" placeholder="Szukaj sceny lub daty…" aria-label="Szukaj sceny lub daty">
    <select aria-label="Stan"><option value="">Wszystkie</option><option value="open">Otwarte i planowane</option><option value="closed">Zakończone i odwołane</option><option value="unknown">Bez statusu</option><option value="unsorted">Bez kolejności</option></select></div>
    <p class="muted" data-move-hint hidden>Wyczyść wyszukiwanie i filtry, aby zmienić kolejność scen.</p><div class="timeline"></div>`
  let mode=modes.includes(saved.mode)?saved.mode:modes[0],moving=false
  const list=el.querySelector('.timeline'),search=el.querySelector('input'),state=el.querySelector('select')
  search.value=saved.search??''
  state.value=saved.filter??''
  function render(){
    Object.assign(saved,{mode,search:search.value,filter:state.value})
    const filtered=!!(state.value||search.value.trim())
    const movable=mode==='wydarzenie'&&!filtered
    el.querySelector('[data-move-hint]').hidden=mode!=='wydarzenie'||!filtered
    el.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('selected',b.dataset.mode===mode))
    el.querySelector('[data-new]').dataset.new=mode
    const arr=lookup(pick(ctx.entries,mode).filter(e=>matchesTimeline(e,state.value)),search.value).sort(order)
    let unplaced=false
    list.innerHTML=arr.map((e,i)=>{
      let section=''
      if(!e.order&&!unplaced){
        unplaced=true
        section='<h2>Bez ustalonej kolejności</h2>'
      }
      return section+`<div class="moment">
        <div><small>${e.order?(mode==='sesja'?'Sesja ':'Pozycja ')+e.order:'Bez pozycji'}</small><strong>${esc(e.date||'Brak daty')}</strong></div>
        <div class="panel"><button data-card="${e.id}"><strong>${esc(e.title)}</strong><small>${esc(clean(e.next||e.meta?.rozdzial||e.notes||'').slice(0,160))}</small></button>
        ${badge(e)}${movable?sceneButtons(arr,i):''}<button class="bare" data-edit="${e.id}" aria-label="Edytuj kolejność i datę" title="Edytuj kolejność i datę">${icon('pencil')}</button></div></div>`
    }).join('')||empty('Nie ma tu jeszcze pasujących wpisów.',mode)
    list.onclick=async event=>{
      const button=event.target.closest('[data-move]')
      if(!button||button.disabled||!movable||moving||state.value||search.value.trim())return
      const i=Number(button.dataset.index),position=button.dataset.move
      const neighbor=position==='append'?null:arr[i+(position==='before'?-1:1)]
      moving=true
      list.setAttribute('aria-busy','true')
      try{
        await ctx.reorder(arr[i],neighbor,position)
      }catch(error){ctx.toast(error.message)}
      finally{
        moving=false
        list.removeAttribute('aria-busy')
      }
    }
    icons()
  }
  el.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;render()})
  el.querySelector('.filters').oninput=render
  render()
}
