import {dialog,esc,icon} from './common.js'
import {fold} from './links.js'

const groups={all:'Wszystko',places:'Miejsca',people:'Osoby i grupy',lore:'Wiedza',story:'Przygody',other:'Pozostałe'}
const rich=s=>esc(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>')
const short=p=>p.name.replace(/ \([^()]*\)$/,'')
const btn=(attr,name,symbol='')=>`<button type="button" ${attr}>${symbol?icon(symbol):''}${esc(name)}</button>`
const link=(p,name=p.name)=>btn('data-place="'+esc(p.id)+'"',name)
const exact=s=>String(s).trim().normalize('NFC').toLowerCase()
export function matchLocation(entry,names){
  if(entry.kind!=='lokacja'||entry.deleted)return
  const found=new Set([entry.title,...(entry.aliases||[])].flatMap(a=>names.get(exact(a))||[]))
  if(found.size===1)return [...found][0]
}
export function placeNames(places){
  const names=new Map()
  for(const p of places)for(const name of [p.name,...(p.aliases||[])]){
    const key=exact(name)
    if(!names.has(key))names.set(key,[])
    names.get(key).push(p.id)
  }
  return names
}
function article(t,byId,currentId,open){
  const books=t.refs.map(r=>[r.title,r.edition,r.label,r.page&&'s. '+r.page+(r.pageEnd&&r.pageEnd!==r.page?'–'+r.pageEnd:'')].filter(Boolean).join(' · '))
  const others=t.places.filter(id=>id!==currentId).map(id=>byId.get(id)).filter(Boolean)
  return `<details class="pg-entry" ${open&&!t.spoiler&&!t.scenario?'open':''}>
    <summary><span>${t.spoiler?'<b>Uwaga na spoilery</b>':''}${t.scenario?'<b>Scenariusz · możliwy przebieg</b>':''}
      ${esc(t.title)}<small>${books.map(esc).join('<br>')}</small></span></summary>
    ${Object.entries(t.facts||{}).map(([k,v])=>`<p><strong>${esc(k)}</strong> ${rich(v)}</p>`).join('')}
    <p>${rich(t.summary)}</p>
    ${others.length?`<div class="pg-chips">${others.map(p=>link(p)).join('')}</div>`:''}
  </details>`
}

export function openPlaces(ctx,{id,query='',map,file,mark,jump,attach,card,location}={}){
  const box=dialog('Kompendium miejsc',`<p class="pg-loading" role="status">Otwieram indeks miejsc…</p>`)
  box.classList.add('places-dialog')
  const find=s=>box.querySelector(s)
  const draw=root=>window.lucide.createIcons({root})
  const maps=(ctx.entries||[]).filter(m=>m.kind==='mapa'&&!m.deleted&&m.id!==map?.id)
  if(map)maps.unshift(map)
  const pins=new Map(),history=[],cardsByPlace=new Map()
  for(const entry of maps)for(const [i,pin] of (entry.markers||[]).entries()){
    if(!pin.placeId)continue
    if(!pins.has(pin.placeId))pins.set(pin.placeId,[])
    pins.get(pin.placeId).push({entry,i,pin})
  }
  const here=p=>pins.get(p.id)?.some(m=>!map||m.entry.id===map.id&&m.pin.file===file)
  let byId,rows,current,offset=0,group='all',request=0,timer
  box.addEventListener('close',()=>{request++;clearTimeout(timer)},{once:true})
  function list(){
    const q=fold(find('[data-filter-places]').value.trim())
    const words=q.split(/\s+/),only=find('[data-only-pins]').checked
    const matches=rows.filter(p=>(!only||here(p))&&words.every(w=>p.words.includes(w)))
      .sort((a,b)=>Number(fold(b.name).startsWith(q))-Number(fold(a.name).startsWith(q)))
    find('.pg-count').textContent=matches.length+' z '+rows.length+' miejsc'
    find('.pg-list').innerHTML=matches.map(p=>`<button data-place="${esc(p.id)}" aria-pressed="${p===current}">
      <span>${esc(p.name)}<small>${esc([p.type,byId.get(p.parent)?.name].filter(Boolean).join(' · '))}</small></span>
      ${here(p)?icon('map-pin'):''}</button>`).join('')||'<p class="muted">Brak pasujących miejsc.</p>'
    draw(find('.pg-list'))
    return matches
  }
  function filterPlaces(){
    const matches=list()
    if(matches.length===1){
      if(matches[0]!==current)choose(matches[0],false,false)
      return
    }
    request++
    clearTimeout(timer)
    current=null
    find('.pg-list [aria-pressed=true]')?.setAttribute('aria-pressed','false')
    find('.pg-main').innerHTML='<p class="muted">'+(matches.length?'Wybierz miejsce ze spisu.':'Brak pasujących miejsc. Zmień zapytanie lub filtr.')+'</p>'
  }
  async function load(){
    clearTimeout(timer)
    const seq=++request,results=find('.pg-results'),filter=find('[data-filter-topics]')
    results.innerHTML='<p class="muted">Wczytuję materiały…</p>'
    try{
      const params=new URLSearchParams({id:current.id,group,offset,q:filter.value})
      const {items,counts,total,pageSize}=await ctx.api('/api/places?'+params)
      if(seq!==request||!box.open)return
      if(!items)throw Error('Indeks miejsc jest niedostępny.')
      find('.pg-groups').innerHTML=Object.entries(groups).filter(([k])=>counts[k]||k===group||k==='all').map(([k,v])=>
        `<button data-group-filter="${k}" aria-pressed="${k===group}">${v} · ${counts[k]}</button>`).join('')
      results.innerHTML=items.map((t,i)=>article(t,byId,current.id,!i&&t.places[0]===current.id)).join('')||
        '<p class="muted">'+(current.count?'Brak wyników. Zmień filtr materiałów.':'Kompendium podaje tylko nazwę i położenie w hierarchii.')+'</p>'
      if(total>pageSize)results.insertAdjacentHTML('beforeend',`<div class="pg-pages">
        ${offset?btn('data-page="-1"','Wstecz','arrow-left'):''}
        <small>${offset+1}–${offset+items.length} z ${total}</small>
        ${offset+pageSize<total?btn('data-page="1"','Dalej','arrow-right'):''}</div>`)
      results.dataset.size=pageSize
      draw(results)
    }catch(error){if(seq===request)results.textContent=error.message}
  }
  function choose(p,remember=true,open=true){
    if(!p)return
    if(current&&current!==p&&remember)history.push(current)
    current=p
    offset=0
    group='all'
    const chain=[]
    for(let parent=byId.get(p.parent);parent&&!chain.includes(parent);parent=byId.get(parent.parent))chain.unshift(parent)
    const children=rows.filter(row=>row.parent===p.id)
    const links=pins.get(p.id)||[]
    const nearby=!links.length&&chain.findLast(parent=>pins.has(parent.id))
    const cards=[...new Set([...links.map(m=>m.pin.target),...(cardsByPlace.get(p.id)||[])].filter(Boolean))].map(k=>ctx.index?.byId.get(k))
      .filter(e=>e?.kind==='lokacja'&&!e.deleted)
    const pane=find('.pg-main')
    pane.innerHTML=`<div class="pg-crumbs">${btn('data-back-list','Spis miejsc','list')}
      ${history.length?btn('data-history','Wstecz','undo-2'):''}${chain.map(a=>link(a)).join('')}</div>
      <div class="pg-title"><div><div class="eyebrow">${esc(p.type)}</div><h2>${esc(p.name)}</h2>
        ${p.aliases?.length?`<small>${esc(p.aliases.join(' · '))}</small>`:''}</div>
        ${attach?btn('data-attach-place class="primary"','Połącz z pinezką','link-2'):''}
        ${mark&&!here(p)?btn('data-mark-place class="primary"','Umieść na mapie','map-pin-plus'):''}</div>
      <div class="pg-chips">
        ${links.map(({entry,pin},i)=>btn('data-jump="'+i+'"',entry.id===map?.id&&pin.file===file?'Pokaż na planszy':entry.title,'map-pin')).join('')}
        ${nearby?btn('data-area="'+esc(nearby.id)+'"','Pokaż okolicę · '+nearby.name,'map'):''}
        ${cards.map(c=>btn('data-card="'+esc(c.id)+'"','Karta · '+c.title,'book-open')).join('')}
      </div>
      ${children.length?`<details class="pg-children" ${children.length<=6?'open':''}><summary>Podległe miejsca · ${children.length}</summary>
        <div class="pg-chips">${children.map(c=>link(c,short(c))).join('')}</div></details>`:''}
      <div class="pg-private">${icon('lock-keyhole')} Tylko MG · Materiały źródłowe. Wzmianka o miejscu nie potwierdza wydarzeń w kampanii.</div>
      <input type="search" data-filter-topics aria-label="Szukaj w materiałach" placeholder="Szukaj w treści i tytułach źródeł…" maxlength="180">
      <div class="pg-groups"></div><div class="pg-results" aria-live="polite"></div>`
    find('[data-filter-topics]').oninput=()=>{
      clearTimeout(timer);request++;group='all';offset=0;timer=setTimeout(load,180)
    }
    if(open)box.classList.add('pg-reading')
    pane.scrollTop=0
    find('.pg-list [aria-pressed=true]')?.setAttribute('aria-pressed','false')
    const row=[...find('.pg-list').children].find(b=>b.dataset.place===p.id)
    row?.setAttribute('aria-pressed','true')
    if(open)row?.scrollIntoView?.({block:'nearest'})
    draw(pane)
    load()
  }
  box.onclick=async ev=>{
    const b=ev.target.closest('button')
    if(!b||!byId)return
    const a=b.dataset
    if(a.place)return choose(byId.get(a.place))
    if('backList' in a){box.classList.remove('pg-reading');find('[data-filter-places]').focus();return}
    if('history' in a)return choose(history.pop(),false)
    if(a.groupFilter){group=a.groupFilter;offset=0;return load()}
    if(a.page){
      offset+=Number(a.page)*Number(find('.pg-results').dataset.size)
      find('.pg-groups').scrollIntoView?.({block:'start'})
      return load()
    }
    if(a.jump!==undefined||a.area){
      const points=pins.get(a.area||current.id)
      const point=a.area?(points.find(m=>m.entry.id===map?.id&&m.pin.file===file)||points[0]):points[Number(a.jump)]
      box.close()
      if(jump)return jump(point.entry,point.i)
      return ctx.atlas(point.entry,point.i)
    }
    if(a.card){box.close();return (card||((id)=>ctx.go('entry',id)))(a.card)}
    if('markPlace' in a){box.close();return mark(current)}
    if('attachPlace' in a){
      box.inert=true
      try{await attach(current);box.close()}
      catch(error){box.inert=false;find('.pg-private').textContent=error.message}
    }
  }
  async function init(){
    const {places}=await ctx.api('/api/places')
    if(!box.open)return
    if(!places?.length){
      find('.pg-loading').textContent='Brak lokalnego kompendium. Instrukcję importu znajdziesz w README w części „Kompendium miejsc”.'
      return
    }
    byId=new Map(places.map(p=>[p.id,p]))
    const names=placeNames(places)
    for(const entry of ctx.entries||[]){
      const key=matchLocation(entry,names)
      if(!key)continue
      if(!cardsByPlace.has(key))cardsByPlace.set(key,[])
      cardsByPlace.get(key).push(entry.id)
    }
    if(location){
      const linked=[...pins.keys()].filter(k=>pins.get(k).some(p=>p.pin.target===location.id))
      id=linked.length===1?linked[0]:matchLocation(location,names)
      if(!id)query=location.title
    }
    rows=[...places].sort((a,b)=>a.name.localeCompare(b.name,'pl'))
    for(const p of rows)p.words=fold([p.name,p.type,byId.get(p.parent)?.name,...(p.aliases||[])].join(' '))
    find('.pg-loading').outerHTML=`<div class="pg-grid"><aside class="pg-side">
      <input type="search" data-filter-places aria-label="Szukaj miejsc" placeholder="Miejsce, region, inna nazwa…" value="${esc(query)}">
      <label><input type="checkbox" data-only-pins> ${map?'Tylko na tej planszy':'Tylko na mapach'}</label>
      <small class="pg-count"></small><div class="pg-list"></div></aside>
      <section class="pg-main"><p class="muted">Wybierz miejsce ze spisu.</p></section></div>`
    find('[data-filter-places]').oninput=filterPlaces
    find('[data-only-pins]').onchange=filterPlaces
    const matches=list()
    const first=byId.get(id)||((!attach&&!location)||matches.length===1?matches[0]:null)
    if(first&&(!id||byId.has(id)))choose(first)
    else if(id)find('.pg-main p').textContent='Brak tego miejsca w aktualnym indeksie. Wybierz inną lokację.'
    if(!id||!byId.has(id)){
      box.classList.remove('pg-reading')
      find('[data-filter-places]').focus()
    }
  }
  init().catch(error=>{if(find('.pg-loading'))find('.pg-loading').textContent=error.message})
  return box
}
