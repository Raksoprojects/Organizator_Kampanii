import {categories as cats,esc,icon,icons,toast,api,dialog,confirmAction,byTitle} from './common.js'
import {createIndex,fold} from './links.js'
import {dashboard,catalogue,timeline,art,lookup} from './views.js'
import {editor} from './editor.js'
import {showEntry} from './detail.js'
import {mountGraph} from './graph.js'
import {shareEntry,showPlayers,showInbox} from './sharing.js'
import {planSession,recapSession} from './planner.js'
import {showReview} from './review.js'
import {confirmed,chapterOf,timelineGroup} from './dates.js'
import {atlas} from './atlas.js'
import {showAtlasCatalog} from './atlas-catalog.js'
import {quickNote} from './quick.js'
import {showEvidence} from './evidence.js'
import {showScreen} from './screen.js'
import {showBoards} from './boards.js'
import {showCalendar} from './calendar.js'
import {showRelations} from './relations.js'
import {showDecisions} from './decisions.js'
import {showCollections} from './collections.js'

const app=document.querySelector('#app')
let user,campaigns=[],scope,entries=[],trash=[],index,bodies,version,loading=0
let view='home',id='',timer,screen
let timelineMode,timelineFocus
const demo=location.port==='4312' && location.hostname==='127.0.0.1'
const brand=`<div class="brand"><img src="/seal.svg" alt=""><div>Kroniki<small>STAREGO ŚWIATA</small></div></div>`
const nav=[
  ['home','layout-dashboard','Pulpit'],
  ['screen','panels-top-left','Ekran MG'],
  ['threads','git-branch','Wątki'],
  ['timeline','history','Oś czasu'],
  ['calendar','calendar-days','Kalendarz'],
  ['effects','footprints','Konsekwencje'],
  ['sessions','book-open','Sesje'],
  ['atlas','map','Atlas'],
  ['graph','network','Mapa powiązań'],
  ['relations','contact-round','Rody i frakcje'],
  ['boards','waypoints','Tablice fabuły'],
  ['decisions','notebook-tabs','Ustalenia MG'],
  ['library','library','Biblioteka'],
  ['collections','list-tree','Spis treści'],
  ['pins','pin','Przypięte'],
  ['evidence','book-check','Przegląd MG'],
  ['review','link-2-off','Brakujące linki'],
  ['players','users','Gracze i dostęp'],
  ['trash','trash-2','Kosz']
]
const current=()=>campaigns.find(c=>c.id===scope)?.title||'Wspólny świat'
const route=(view,id)=>[scope,view,id].map(x=>encodeURIComponent(x||'')).join('/')
const notice=e=>toast(e.message||'Połączenie przerwane.')
function go(dest,key='',replace=false){
  if(screen?.dirty())return screen.flush().then(()=>go(dest,key,replace)).catch(notice)
  if(!['entry',...nav.map(n=>n[0])].includes(dest))dest='home'
  if(dest==='entry'&&!index.byId.has(key)){dest='library';key=''}
  if(dest==='timeline'&&key){
    const linked=key.startsWith('linked:')&&index.byId.get(key.slice(7))
    const event=index.byId.get(key)
    if(linked){
      const related=new Set([...index.links.get(linked.id),...index.backlinks.get(linked.id)])
      timelineMode=entries.some(e=>related.has(e.id)&&timelineGroup(e)==='historia')?'historia':'wydarzenie'
    }else if(event&&['sesja','wydarzenie'].includes(event.kind)&&timelineGroup(event)){
      timelineMode=timelineGroup(event)
      timelineFocus=key
    }else key=''
  }
  view=dest
  id=key
  const hash='#'+route(dest,key)
  const previousY=window.scrollY
  if(location.hash!==hash){
    if(!replace)history.replaceState({...history.state,scrollY:previousY},'',location.href)
    history[replace?'replaceState':'pushState']({previous:!replace},'',hash)
  }
  draw()
  window.scrollTo(0,replace?(history.state?.scrollY??0):0)
}
async function load(target,accept=()=>true){
  const n=++loading
  const available=await api('/api/campaigns')
  const s=target==='world'||available.some(c=>!c.archived&&c.id===target)?target:available.find(c=>!c.archived)?.id||'world'
  const state=await api('/api/state?scope='+encodeURIComponent(s))
  if(n!==loading||!accept())return false
  campaigns=available
  scope=s
  localStorage.setItem('campaign',s)
  update(state)
  return true
}
function update(state){
  version=state.version
  entries=state.entries.filter(e=>!e.deleted).sort(byTitle)
  trash=state.entries.filter(e=>e.deleted)
  index=createIndex(entries)
  const memo=new Map()
  bodies={get(key){
    if(!memo.has(key)){
      const e=index.byId.get(key)
      memo.set(key,e?fold([e.body,e.notes,e.next,e.path,e.summary,e.appearance,e.known,e.gm,e.development,JSON.stringify(e.reveals),JSON.stringify(e.meta)].join(' ')):'')
    }
    return memo.get(key)
  }}
}
async function followHash(){
  if(user?.role!=='gm')return
  if(screen?.dirty()){
    try{await screen.flush()}catch(error){history.replaceState(null,'','#'+route(view,id));throw error}
  }
  if(document.querySelector('dialog[open]')){
    history.replaceState(null,'','#'+route(view,id))
    return
  }
  const [target,page,key]=location.hash.slice(1).split('/').map(decodeURIComponent)
  if(!scope||scope!==target) {
    if(!await load(target||localStorage.getItem('campaign')))return
  }
  go(page||'home',key||'',true)
}
async function save(e,patch,action='save'){
  const origin=scope
  const result=await api('/api/entry',{scope,entry:{...patch,id:e.id,version:e.version},action,base:version})
  if(origin!==scope)throw new Error('Zapisano w poprzednio otwartej kampanii.')
  if(result.changes&&result.base===version){
    const changed=new Map(result.changes.map(row=>[row.id,row]))
    update({version:result.version,entries:[...entries.filter(row=>!changed.has(row.id)),...changed.values(),...trash]})
  }else if(result.entry&&version+1===result.version){
    const rows=[...entries,...trash].filter(row=>row.id!==result.id)
    if(!result.entry.deleted||result.entry.scope===scope)rows.push(result.entry)
    update({version:result.version,entries:rows})
  }else await load(scope)
  return result.id
}
async function upload(file,{map=false}={}){
  const limit=map?16:8
  if(file.size>limit*1024*1024)throw Error('Obraz może zajmować najwyżej '+limit+' MiB.')
  const image=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('Nie udało się odczytać obrazu.'))
    reader.readAsDataURL(file)
  })
  return (await api('/api/image',{image,map})).file
}
function edit(entry){
  const origin=scope
  editor(entry,{scope,entries,index,upload,calendarDay:screen?.selected?.(),save:async patch=>{
    if(scope!==origin)throw new Error('Zmieniła się kampania. Zapis został wstrzymany.')
    const key=await save(entry,patch)
    go('entry',key)
  }})
}
function create(kind,initial={}){
  const next=kind==='sesja'?{order:1+Math.max(0,...entries.filter(e=>e.kind===kind).map(e=>e.order))}:{}
  edit({kind,...next,...initial})
}
function context(){
  const originScope=scope,base=version,main=app.querySelector('#main')
  const active=()=>originScope===scope&&main?.isConnected
  return {api,icon,esc,dialog,toast,go,scope,title:current(),entries,trash,index,bodies,edit,create,upload,timelineMode,timelineFocus,base,active,
    calendarRoute:n=>{
      if(!active()||view!=='calendar')return
      id=String(n)
      history.replaceState(history.state,'','#'+route('calendar',id))
    },
    relationRoute:key=>{
      if(!active()||view!=='relations'||id===key)return
      id=key
      history.replaceState(history.state,'','#'+route('relations',id))
    },
    collectionRoute:key=>{
      if(!active()||view!=='collections'||id===key)return
      id=key
      history.replaceState(history.state,'','#'+route('collections',id))
    },
    screenSaved:async(dest,key)=>{
      if(active()&&await load(scope)&&active())go(dest,key,true)
    },
    transfer:async options=>{
      if(originScope!==scope)throw Error('Zmieniła się kampania.')
      const result=await api('/api/transfer',{scope,base,...options})
      if(originScope!==scope)throw Error('Zapisano w poprzednio otwartej kampanii.')
      const changes=new Map(result.changes.map(row=>[row.id,row]))
      if(version===result.base)update({version:result.version,entries:[...entries.map(e=>changes.get(e.id)||e),...trash]})
      else await load(scope)
      timelineMode=options.to
      timelineFocus=options.ids[0]
      go('timeline')
      toast('Przeniesiono wydarzenia · '+options.ids.length+'. Wiedza graczy bez zmian.')
    },
    atlas:(e,pin,path)=>{
      if(!e.images?.length)return edit(e)
      const anchor=pin!=null?'~m'+pin:path!=null?'~r'+path:''
      go('atlas',e.id+(anchor?anchor+'~'+e.version:''))
    },
    createMap:async patch=>{
      if(!active())throw Error('Zmieniła się kampania. Otwórz ponownie Atlas.')
      const key=await save({},patch)
      if(active())go('atlas',key)
    },
    recap:e=>recapSession(e,context()).catch(notice),
    persist:async(e,patch)=>{
      if(originScope!==scope)throw Error('Zmieniła się kampania. Zapis został wstrzymany.')
      const key=await save(e,patch)
      if(view==='atlas'&&active())return index.byId.get(key)
      const y=window.scrollY
      draw()
      window.scrollTo(0,y)
      return index.byId.get(key)
    },
    latestIndex:()=>({entries,index}),
    insert:(anchor,mode)=>create('wydarzenie',{
      status:confirmed(anchor)?'potwierdzone':'planowane',
      chapter:chapterOf(anchor),era:anchor.era,placement:{mode,target:anchor.id}
    }),
    place:async(e,anchor,mode)=>{
      await save(e,{placement:{mode,target:anchor.id}})
      if(view==='timeline')draw()
    },
    unlock:async(e,i)=>{
      const reveals=e.reveals.map((r,j)=>i===j?{...r,unlocked:!r.unlocked}:r)
      try{
        await save(e,{reveals})
        const y=window.scrollY
        draw()
        window.scrollTo(0,y)
        toast(reveals[i].unlocked?'Odblokowano dla MG. Gracze nie otrzymali tekstu.':'Sekret zamknięty. Udostępnieniami zarządzasz w panelu graczy.')
      }catch(err){notice(err)}
    },
    reorder:async(e,neighbor,position)=>{
      const origin=scope
      const result=await api('/api/reorder',{scope,id:e.id,target:neighbor?.id,position,base:version})
      if(origin!==scope)return
      const changes=new Map(result.changes.map(row=>[row.id,row]))
      update({version:result.version,entries:[...entries.map(row=>changes.get(row.id)||row),...trash]})
      if(view==='timeline')draw()
    },
    pin:async e=>{
      const toggle=async()=>{await save(e,{pinned:!e.pinned});draw();toast(e.pinned?'Odpięto wpis':'Przypięto wpis')}
      if(e.scope==='world'&&scope!=='world')return confirmAction('Utworzyć wersję kampanii?','Zmiana przypięcia utworzy własną wersję tej karty w kampanii. Kolejne zmiany wspólnego wpisu nie będą w niej widoczne.','Kontynuuj',toggle)
      try{await toggle()}catch(err){notice(err)}
    },
    share:(e,s)=>e.meta?.tylko_mg===true?toast('To prywatny materiał MG.'):shareEntry(e,s,context()).catch(notice),
    remove:e=>confirmAction('Przenieść do kosza?',e.title+' · Wcześniej udostępnione fragmenty pozostaną u graczy do chwili cofnięcia dostępu.','Przenieś do kosza',async()=>{
      await save(e,{},'delete')
      go('library')
      toast('Wpis można przywrócić z kosza.')
    }),
    revert:e=>confirmAction('Przywrócić wersję świata?','Usuniesz lokalne zmiany w tym wpisie.','Przywróć wersję świata',async()=>{
      await save(e,{},'revert');draw()
    })}
}
function chooseCampaign(){
  const d=dialog('Świat i kampanie',`<div class="stack camp-list">
  <button data-scope="world">${icon('globe')} Wspólny świat</button>
  ${campaigns.map(c=>`<div class="row"><button data-scope="${c.id}" ${c.archived?'disabled':''}>${icon('book-open')} <span>${esc(c.title)}</span>${c.archived?' · archiwum':''}</button>
  <button data-rename="${c.id}" title="Zmień nazwę">${icon('pencil')}</button>
  <button data-archive="${c.id}" title="${c.archived?'Przywróć':'Archiwizuj'}">${icon(c.archived?'archive-restore':'archive')}</button></div>`).join('')}
  <form class="stack"><label>Nowa kampania<input required name="title" maxlength="160" placeholder="Nazwa kampanii"></label>
  <p class="muted">Każda kampania korzysta ze wspólnej bazy świata. Zmiany wprowadzone w kampanii dotyczą tylko jej.</p>
  <button class="primary">${icon('plus')} Utwórz kampanię</button></form></div>`)
  const select=async key=>{await load(key);d.close();go('home')}
  const form=d.querySelector('form')
  d.onclick=async ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    const {scope:id,rename,archive}=b.dataset
    if(id) return select(id)
    if(rename){
      form.dataset.id=rename
      form.querySelector('label').firstChild.textContent='Nazwa kampanii'
      form.querySelector('input').value=campaigns.find(c=>c.id===rename).title
      form.querySelector('button').textContent='Zapisz nazwę'
      form.querySelector('input').focus()
    }
    if(archive){
      const c=campaigns.find(c=>c.id===archive)
      const action=async()=>{
        await api('/api/campaign',{id:archive,archived:!c.archived})
        await select(c.archived?c.id:scope)
      }
      if(c.archived)return action()
      confirmAction('Archiwizować kampanię?',c.title+' · Możesz ją przywrócić w tym samym menu. Materiały graczy pozostaną dostępne.','Archiwizuj',action)
    }
  }
  form.onsubmit=async ev=>{
    ev.preventDefault()
    try{
      const result=await api('/api/campaign',{id:form.dataset.id,name:form.querySelector('input').value})
      await select(result.id)
    }catch(e){let p=form.querySelector('p');p.textContent=e.message;p.className='error'}
  }
}
function search(){
  const d=dialog('Szukaj w kronikach',`<input type="search" autofocus placeholder="Tytuł, przydomek, tag lub fragment…" aria-label="Szukaj"><div class="search-results"></div>`)
  const input=d.querySelector('input'),out=d.querySelector('.search-results')
  const drawHits=()=>{
    const hits=lookup(entries,input.value,bodies)
    out.innerHTML=hits.slice(0,40).map(e=>`<button data-id="${e.id}">${icon(cats[e.kind][1])}<span>${esc(e.title)}</span><small>${cats[e.kind][2]}</small></button>`).join('')||'<p class="muted">Nie znaleziono wpisów.</p>'
    out.scrollTop=0
    icons()
  }
  input.oninput=drawHits
  d.onkeydown=e=>{
    if(e.key==='Enter'&&e.target===input)out.querySelector('button')?.click()
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      const nodes=[input,...out.querySelectorAll('button')]
      e.preventDefault()
      nodes[nodes.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)]?.focus()
    }
  }
  out.onclick=e=>{const b=e.target.closest('button');if(b){d.close();go('entry',b.dataset.id)}}
  drawHits()
  input.focus()
}
function chooseType(){
  const d=dialog('Dodaj wpis',`<div class="choices">${Object.entries(cats).map(([k,c])=>`<button data-kind="${k}">${icon(c[1])}${c[2]}</button>`).join('')}</div>`)
  d.querySelector('.choices').onclick=e=>{const b=e.target.closest('button');if(b){d.close();create(b.dataset.kind)}}
}
function draw(){
  screen?.stop()
  screen=undefined
  app.classList.remove('expanded')
  const navButton=([key,symbol,label])=>`<button class="${key===view?'on':''}" data-view="${key}">${icon(symbol)}${label}</button>`
  const title=nav.find(n=>n[0]===view)?.[2]||'Karta wpisu'
  const archiveIndex=nav.findIndex(([key])=>key==='library')
  document.title=title+' • '+current()+' – Kroniki'
  const sidebarY=document.querySelector('.sidebar')?.scrollTop||0
  app.innerHTML=`<aside class="sidebar">
   ${brand}<button class="campaign" data-do="campaign">${icon('book-marked')}<span>${esc(current())}</span>${icon('chevrons-up-down')}</button>
   <div class="nav-caption">Kampania</div>
   <nav>${nav.slice(0,archiveIndex).map(navButton).join('')}</nav>
   <div class="nav-caption">Archiwum</div>
   <nav>${nav.slice(archiveIndex).map(navButton).join('')}</nav>
   <footer class="identity row"><b>MG</b><div><strong>${esc(user.login)}</strong><small>Mistrz Gry</small></div>${demo?'':`<button class="bare" data-do="logout" title="Wyloguj" aria-label="Wyloguj">${icon('log-out')}</button>`}</footer>
   </aside><div class="scrim" data-do="menu"></div>
   <div class="workspace"><header class="topbar row"><button class="bare menu" aria-label="Menu" data-do="menu">${icon('menu')}</button>
     <div class="crumb row">${view==='home'?icon('layout-dashboard'):`<button class="bare" title="Wróć" data-do="back">${icon('arrow-left')}</button>`}${esc(title)}</div>
     <button class="search" data-do="search" aria-label="Szukaj">${icon('search')}<span>Szukaj w kronikach…</span><kbd>Ctrl K</kbd></button>
     <button class="quick-open" data-do="quick" aria-label="Szybka notatka" title="Szybka notatka">${icon('notebook-pen')}<span>Notatka</span></button>
     <button class="primary add" data-do="new">${icon('plus')} Dodaj<span> wpis</span></button>
   </header>${demo?'<div class="demo-strip">Demo · dane przykładowe <a href="http://127.0.0.1:4310">Otwórz swoje kroniki →</a></div>':''}<main id="main"></main></div>`
  app.querySelector('.sidebar').scrollTop=sidebarY
  const el=app.querySelector('#main')
  const ctx=context()
  if(view==='home')dashboard(el,ctx)
  else if(view==='atlas'){
    const [key,anchor,revision]=id.split('~')
    const entry=index.byId.get(key)
    if(entry?.kind==='mapa'&&entry.images?.length)screen=atlas(entry,ctx,el,revision===entry.version&&/^[mr]\d+$/.test(anchor)?anchor:'')
    else showAtlasCatalog(el,ctx)
  }
  else if(view==='screen')screen=showScreen(el,ctx,id)
  else if(view==='boards')screen=showBoards(el,ctx,id)
  else if(view==='calendar')screen=showCalendar(el,ctx,id)
  else if(view==='relations')screen=showRelations(el,ctx,id)
  else if(view==='decisions')screen=showDecisions(el,ctx)
  else if(view==='collections')screen=showCollections(el,ctx,id)
  else if(view==='entry')screen=showEntry(el,index.byId.get(id),ctx)
  else if(view==='players')showPlayers(el,ctx).catch(notice)
  else if(view==='timeline'){
    timelineMode=timelineFocus=undefined
    timeline(el,ctx,id.startsWith('linked:')?index.byId.get(id.slice(7)):undefined)
  }
  else if(view==='review')showReview(el,ctx)
  else if(view==='evidence')showEvidence(el,ctx)
  else if(view==='graph'){
    el.innerHTML='<h1>Mapa powiązań</h1><div id="map"></div>'
    const focus=index.byId.get(id)||entries.find(e=>e.pinned)||entries.find(e=>e.kind==='wątek'&&e.status==='aktywny')||entries[0]
    mountGraph(el.querySelector('#map'),{entries,index,focusId:focus?.id,open:key=>go('entry',key),select:key=>go('graph',key),save:async patch=>{await save(focus,patch);go('graph',focus.id)}})
  }else catalogue(el,ctx,view,id)
  icons()
}
app.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-do],[data-view],[data-card],[data-new],[data-edit],[data-restore]')
  if(!btn)return
  const {do:what,view:dest,card,new:kind,edit:key,restore}=btn.dataset
  try{
    if(screen?.dirty()&&what!=='menu')await screen.flush()
    if(dest){
      if(dest==='timeline')timelineMode=btn.dataset.timeline||'historia'
      return go(dest)
    }
    if(card)return go('entry',card)
    if(kind)return create(kind)
    if(key)return edit(index.byId.get(key))
    if(restore){await save(trash.find(e=>e.id===restore),{},'restore');draw();toast('Przywrócono wpis.');return}
    switch(what){
      case 'menu':return app.classList.toggle('expanded')
      case 'campaign':app.classList.remove('expanded');return chooseCampaign()
      case 'search':return search()
      case 'new':return chooseType()
      case 'quick':{
        const origin=scope
        return quickNote({scope,upload,create,submit:async patch=>{
          if(scope!==origin)throw Error('Zmieniła się kampania. Zapis został wstrzymany.')
          const key=await save({},patch)
          go('entry',key)
        }})
      }
      case 'plan':return planSession(context())
      case 'back':return history.state?.previous?history.back():go('home')
      case 'logout':await api('/api/logout',{});location.reload();return
    }
  }catch(err){notice(err)}
})
function login(setup,local){
  const blocked=setup&&!local
  app.innerHTML=`<div class="access"><div class="cover">${art}</div><div class="gate">
    ${brand}
    <form class="panel stack"><div class="eyebrow"><span class="diamond"></span>${setup?'Pierwsze uruchomienie':'Prywatne archiwum'}</div>
    <h1>${setup?'Konto Mistrza Gry':'Zaloguj się'}</h1>
    ${blocked?'<p>Najpierw utwórz konto MG na komputerze.</p>':`
    ${setup?'<p class="muted">Ustaw swój login i hasło do kronik. Użyjesz ich także na telefonie.</p>':''}
    <label>Login<input name="login" required minlength="2" maxlength="48" autocomplete="username" value="${setup?'MG':''}"></label>
    <label>Hasło<input name="password" type="password" required minlength="10" maxlength="256" placeholder="${setup?'Minimum 10 znaków':''}" autocomplete="${setup?'new-password':'current-password'}"></label>
    ${setup?'<label>Powtórz hasło<input type="password" name="confirm" required autocomplete="new-password"></label>':''}
    <p role="alert" class="error"></p>
    <button class="primary">${setup?'Utwórz konto i otwórz kroniki':'Otwórz kroniki'} ${icon('arrow-right')}</button>`}
    </form></div></div>`
  icons()
  const form=app.querySelector('form')
  form.onsubmit=async e=>{
    e.preventDefault()
    const {login,password,confirm}=Object.fromEntries(new FormData(form))
    try{
      if(setup&&password!==confirm)throw Error('Hasła muszą być identyczne.')
      form.querySelector('button').disabled=true
      user=await api('/api/'+(setup?'setup':'login'),{login,password})
      form.reset()
      await start().catch(startError)
    }catch(e){form.querySelector('.error').textContent=e.message;form.querySelector('button').disabled=false}
  }
}
async function start(){
  clearInterval(timer)
  app.classList.remove('expanded')
  if(user.role==='gm'){
    app.innerHTML='<div class="loader">Otwieram kroniki…</div>'
    await followHash()
  } else {
    app.innerHTML=`<div class="inbox"><header class="row">${brand}<button data-do="logout">${icon('log-out')}Wyloguj</button></header><main></main></div>`
    await showInbox(app.querySelector('main'),context())
    icons()
  }
  timer=setInterval(async()=>{
    if(document.hidden||document.querySelector('dialog[open]'))return
    try{
      if(user.role==='player')return await showInbox(app.querySelector('main'),context())
      const currentScreen=screen,previousScope=scope
      const idle=()=>currentScreen===screen&&!screen?.busy()&&!document.querySelector('dialog[open]')
      if(!idle())return
      let missing=false
      try{await currentScreen?.check?.()}catch(error){
        if(error.status!==404)throw error
        missing=true
      }
      if((missing||(await api('/api/version')).version!==version)&&idle()&&await load(scope,idle)){
        if(scope!==previousScope){
          go('home','',true)
          toast('Kampania trafiła do archiwum. Możesz ją przywrócić w menu kampanii.')
        }else if(screen?.refresh&&!missing){
          document.querySelector('.campaign span').textContent=current()
          screen.refresh(context())
        }else go(view,id,true)
      }
    }catch(e){notice(e)}
  },15000)
}
window.addEventListener('expired',()=>{if(!screen?.dirty()&&!document.querySelector('dialog[open]'))location.reload()})
history.scrollRestoration='manual'
window.addEventListener('popstate',()=>followHash().catch(notice))
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')app.classList.remove('expanded')
  if(user?.role!=='gm'||!index||document.querySelector('dialog[open]'))return
  if((e.ctrlKey||e.metaKey)&&['k','o'].includes(e.key.toLowerCase())){e.preventDefault();search()}
})
async function init(){
  const state=await api('/api/me')
  user=state.user
  if(user)await start()
  else login(state.setup,state.local)
}
function startError(e){
  app.innerHTML=`<div class="loader"><p>${esc(e.message)}</p><button>Spróbuj ponownie</button></div>`
  app.querySelector('button').onclick=()=>location.reload()
}
init().catch(startError)

