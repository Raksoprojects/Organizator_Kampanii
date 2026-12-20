import {categories,esc,icon,dialog,excerpt,confirmAction} from './common.js'
import {confirmed,isOpen} from './dates.js'
import {fold} from './links.js'
import {attachCards,isMaterial} from './screen-plan.js'
import {previewCard} from './screen-card.js'
import {connector,fitView,freeSpot} from './board-geometry.js'
import {bindGestures,zoomAt} from './board-gestures.js'
import {pickBoardCards} from './board-pick.js'
import {boardTitle,editBoardNode,editBoardEdge} from './board-dialogs.js'

const button=(action,symbol,title,show=true,style='')=>`<button type="button" class="${style}" data-wb="${action}" title="${title}" aria-label="${title}">${icon(symbol)}${show?`<span>${title}</span>`:''}</button>`
const paint=root=>window.lucide.createIcons({root})
const image=node=>`<img draggable="false" alt="" src="/api/image?file=${encodeURIComponent(node.file)}">`
const clamp=n=>Math.max(-100000,Math.min(100000,Math.round(n)))
const uid=()=>crypto.randomUUID()

function face(n,entry){
  let [symbol,kind]=n.kind==='note'?['notebook-pen','Notatka MG']:n.kind==='image'?['image','Obraz']:['link-2-off','Brak karty']
  let title=n.title||(n.kind==='card'?'Niedostępna karta':n.kind==='note'?'Notatka':'Obraz'),note=n.text
  if(entry){
    title=entry.title
    const category=categories[entry.kind]
    symbol=category[1]
    kind=category[2]
    if(entry.kind==='wydarzenie')kind=confirmed(entry)?'Fakt':isOpen(entry)?'Propozycja':entry.status
    if(entry.kind==='sesja')kind=confirmed(entry)?'Rozegrana sesja':'Plan sesji'
    if(!note)note=excerpt(entry)
  }
  return `<button type="button" class="wb-node wb-${n.color} wb-${n.kind}" data-node="${esc(n.id)}"
      style="left:${n.x}px;top:${n.y}px" title="${esc(title)}">
    ${n.kind==='image'?image(n):''}
    <span>${icon(symbol)} ${esc(kind)}${entry?.date?`<time>${esc(entry.date)}</time>`:''}</span>
    <strong>${esc(title)}</strong>
    ${note&&n.kind!=='image'?`<small>${esc(note.slice(0,200))}</small>`:''}</button>`
}

export function boardCanvas(el,ctx,initial,actions){
  let state=initial,view=actions.view,selected,joining=false,dragStart
  const undo=[],redo=[]
  const card=n=>n?.kind==='card'?ctx.index.byId.get(n.cardId):null
  const nodeById=id=>state.nodes.find(n=>n.id===id)
  const selection=()=>selected?.type==='node'?nodeById(selected.id):state.edges.find(e=>e.id===selected?.id)
  const materials=()=>state.nodes.map(card).filter(isMaterial)
  el.classList.add('wb-workspace')
  el.innerHTML=`<div class="wb-head row">
    ${button('list','arrow-left','Moje tablice',false)}
    <div><div class="eyebrow">${icon('lock-keyhole')} Tylko dla MG</div><h1></h1></div>
    ${button('rename','pencil','Zmień nazwę',false,'bare')}
    <div class="wb-status" role="status"></div>
    ${button('copy','copy','Zapisz kopię',true,'wb-copy')}
  </div>
  <div class="wb-error error" role="alert" hidden></div>
  <div class="wb-surface panel">
    <div class="wb-controls">
      ${button('card','plus','Karty',true,'primary')}
      ${button('note','sticky-note','Notatka')}
      ${button('image','image','Obraz')}
      <span class="wb-rule"></span>
      ${button('connect','move-up-right','Połącz')}
      ${button('screen','panels-top-left','Na ekran MG')}
      <span class="wb-gap"></span>
      ${button('find','search','Znajdź na tablicy',false)}
      ${button('undo','undo-2','Cofnij',false)}
      ${button('redo','redo-2','Ponów',false)}
      ${button('expand','maximize','Pełny ekran',false)}
    </div>
    <div class="wb-stage" tabindex="0" aria-label="Obszar tablicy">
      <div class="wb-plane">
        <svg class="wb-lines" width="1" height="1" aria-hidden="true">
          <defs><marker id="wb-arrow" orient="auto" markerWidth="7" markerHeight="7" refX="6.8" refY="3.5"><path d="M0 0 L7 3.5 0 7 1.8 3.5Z" fill="#d9b685"/></marker></defs>
          <g></g>
        </svg>
        <div class="wb-nodes"></div><div class="wb-labels"></div>
      </div>
      <div class="wb-empty"><strong>Zacznij od tropu</strong><p>Dodaj kartę, notatkę lub obraz. Wybierz „Połącz”, aby narysować strzałkę.</p></div>
    </div>
    <div class="wb-bottom">
      <div class="wb-actions"></div>
      <div class="wb-zoom">${button('out','minus','Oddal',false)}<output></output>
        ${button('in','plus','Przybliż',false)}${button('fit','scan','Dopasuj do okna',false)}</div>
    </div>
  </div>`
  const find=s=>el.querySelector(s)
  const stage=find('.wb-stage'),plane=find('.wb-plane'),faces=find('.wb-nodes')
  const labels=find('.wb-labels'),lines=find('.wb-lines g'),bar=find('.wb-actions')
  const control=key=>find(`[data-wb="${key}"]`)
  const width=()=>stage.clientWidth||900,height=()=>stage.clientHeight||570
  const fit=()=>pan(fitView(state.nodes,width(),height()))
  function focusNode(node){
    pan(fitView([node],width(),height()))
  }
  function locate(){
    const d=dialog('Znajdź na tablicy',`<input type="search" aria-label="Szukaj na tablicy" placeholder="Nazwa, dopisek lub treść notatki…" autofocus><div class="wb-results stack"></div>`)
    const query=d.querySelector('input'),out=d.querySelector('.wb-results')
    const list=state.nodes.map(n=>{
      const entry=card(n),title=nodeElements.get(n.id).title
      return {id:n.id,title,symbol:entry?categories[entry.kind][1]:n.kind==='image'?'image':'sticky-note',
        terms:fold([title,n.text,entry?.date].filter(Boolean).join(' '))}
    })
    query.oninput=()=>{
      const term=fold(query.value)
      out.innerHTML=list.filter(row=>row.terms.includes(term)).map(row=>
        `<button data-result="${esc(row.id)}">${icon(row.symbol)}${esc(row.title)}</button>`).join('')||'<p class="muted">Brak pasujących elementów.</p>'
      paint(out)
    }
    query.oninput()
    query.onkeydown=e=>{if(e.key==='Enter')out.querySelector('button')?.click()}
    out.onclick=e=>{
      const id=e.target.closest('button')?.dataset.result
      if(!id)return
      d.close()
      focusNode(nodeById(id))
      activate('node',id)
    }
  }
  function pan(next){
    view=next
    plane.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.scale})`
    stage.style.backgroundPosition=`${view.x}px ${view.y}px`
    stage.style.backgroundSize=`${26*view.scale}px ${26*view.scale}px`
    find('.wb-zoom output').textContent=Math.round(100*view.scale)+'%'
  }

  const paths=new Map(),nodeElements=new Map()
  function drawEdge(edge,pair){
    const c=connector(nodeById(edge.from),nodeById(edge.to))
    pair.group.querySelectorAll('path').forEach(path=>path.setAttribute('d',c.path))
    Object.assign(pair.label.style,{left:c.x+'px',top:c.y+'px'})
  }
  function render(){
    const heading=find('h1')
    heading.textContent=heading.title=state.title
    find('.wb-empty').hidden=state.nodes.length>0
    faces.innerHTML=state.nodes.map(n=>face(n,card(n))).join('')
    paint(faces)
    nodeElements.clear()
    for(const n of faces.children)nodeElements.set(n.dataset.node,n)
    lines.innerHTML=state.edges.map(e=>`<g data-edge="${esc(e.id)}"><path class="wb-hit"/><path class="wb-line" marker-end="url(#wb-arrow)"/></g>`).join('')
    labels.innerHTML=state.edges.map(e=>`<button class="wb-tag" data-edge="${esc(e.id)}" title="${esc(e.label||'Połączenie')}">${esc(e.label||'·')}</button>`).join('')
    paths.clear()
    state.edges.forEach((edge,i)=>{
      const pair={group:lines.children[i],label:labels.children[i]}
      paths.set(edge.id,pair)
      drawEdge(edge,pair)
    })
    control('undo').disabled=!undo.length
    control('redo').disabled=!redo.length
    for(const key of ['note','image','card'])control(key).disabled=state.nodes.length>=200
    control('screen').disabled=!materials().length
    control('find').disabled=!state.nodes.length
    select()
  }
  function select(type,id,link=false){
    selected=id?{type,id}:undefined
    joining=link
    const item=selection(),entry=card(item)
    const activeNode=type==='node'?id:null
    for(const [key,btn] of nodeElements)btn.setAttribute('aria-pressed',String(key===activeNode))
    for(const [key,p] of paths){
      const on=type==='edge'&&key===id
      p.label.setAttribute('aria-pressed',String(on))
      p.group.classList.toggle('picked',on)
    }
    control('connect').setAttribute('aria-pressed',String(link))
    stage.classList.toggle('joining',link)
    if(link)bar.innerHTML=`<span>${item?'Wskaż cel strzałki':'Wskaż początek strzałki'}</span>${button('clear','x','Anuluj')}`
    else if(!item)bar.innerHTML=`<small>${icon('mouse-pointer-2')} <span>Przeciągaj elementy lub tło. Kliknij, aby wybrać.</span></small>`
    else bar.innerHTML=[
      (entry||item.kind==='image')&&button('preview','eye','Podgląd'),
      button('edit','pencil',item.kind==='card'?'Dopisek MG':'Edytuj'),
      isMaterial(entry)&&button('single','panels-top-left','Na ekran MG'),
      entry&&['wydarzenie','sesja'].includes(entry.kind)&&button('timeline','history','Oś czasu'),
      button('remove','trash-2','Usuń z tablicy',false,'danger'),
      button('clear','x','Odznacz',false,'bare')
    ].filter(Boolean).join('')
    paint(bar)
  }
  function remember(before){
    undo.push(before)
    if(undo.length>30)undo.shift()
    redo.length=0
    control('undo').disabled=false
    control('redo').disabled=true
    actions.changed()
  }
  function change(fn){
    const before=structuredClone(state)
    fn()
    remember(before)
    render()
  }
  function travel(from,to){
    if(!from.length)return
    to.push(state)
    state=from.pop()
    actions.changed()
    render()
  }
  function place(node){
    const cx=(width()/2-view.x)/view.scale,cy=(height()/2-view.y)/view.scale
    state.nodes.push({...node,...freeSpot(state.nodes,cx,cy)})
  }
  function add(kind){
    if(state.nodes.length>=200)return
    const next=()=>({id:uid(),kind,color:'gold'})
    if(kind==='card'){
      const existing=new Set(state.nodes.map(n=>n.cardId).filter(Boolean))
      return pickBoardCards(ctx,existing,200-state.nodes.length,ids=>{
        if(!ids.length)return
        change(()=>ids.forEach(cardId=>place({...next(),cardId})))
        fit()
      })
    }
    editBoardNode(ctx,next(),node=>{change(()=>place(node));fit()})
  }
  function edit(item){
    const apply=result=>change(()=>Object.assign(item,result))
    if(item.kind)editBoardNode(ctx,item,apply)
    else editBoardEdge(item,apply)
  }
  function activate(type,id){
    if(!joining){
      select(type,id)
      if(type==='node'&&view.scale<.65)focusNode(nodeById(id))
      return
    }
    if(type!=='node')return
    if(!selected)return select(type,id,true)
    const from=selected.id,to=id
    if(from===to)return ctx.toast('Wybierz inny element jako cel.')
    const match=state.edges.find(e=>e.from===from&&e.to===to||e.from===to&&e.to===from)
    select()
    if(match)return edit(match)
    if(state.edges.length>=500)return ctx.toast('Osiągnięto limit 500 strzałek.')
    editBoardEdge({id:uid(),from,to,label:''},edge=>change(()=>state.edges.push(edge)))
  }
  function remove(){
    if(!selected)return
    const {type,id}=selected
    change(()=>{
      if(type==='edge')state.edges=state.edges.filter(e=>e.id!==id)
      else{
        state.nodes=state.nodes.filter(n=>n.id!==id)
        state.edges=state.edges.filter(e=>e.from!==id&&e.to!==id)
      }
    })
  }

  function peek(item){
    if(card(item))return previewCard(item.cardId,ctx)
    if(item.kind==='image'){
      const d=dialog(item.title||'Obraz',image(item)+`<p>${esc(item.text)}</p>`)
      d.classList.add('wb-lightbox')
    }else edit(item)
  }
  function status(mode,error){
    const status=find('.wb-status'),failed=find('.wb-error')
    status.textContent=({saved:'Zapisano',dirty:'Zmiany…',saving:'Zapisuję…',failed:'Błąd zapisu'})[mode]
    failed.hidden=mode!=='failed'
    if(mode==='failed'){
      failed.innerHTML=`${esc(error.message)} ${button('copy','copy','Zapisz kopię')}`
      if(error.status===404)failed.innerHTML=`Kampania jest niedostępna. ${button('restore','archive-restore','Przywróć kampanię i zapisz')}`
      else if(error.status!==409)failed.insertAdjacentHTML('beforeend',button('retry','refresh-cw','Spróbuj ponownie'))
      paint(failed)
    }
  }
  function expand(){
    const full=el.classList.toggle('wb-full')
    control('expand').outerHTML=button('expand',full?'minimize':'maximize',full?'Zamknij pełny ekran':'Pełny ekran',false)
    paint(control('expand'))
    fit()
  }
  function act(key){
    const item=selection()
    switch(key){
      case 'list':return ctx.go('boards')
      case 'rename':return boardTitle(state.title,'Zmień nazwę tablicy',title=>change(()=>{state.title=title}))
      case 'copy':return boardTitle(('Kopia · '+state.title).slice(0,160),'Zapisz jako osobną tablicę',async title=>{
        // Po konflikcie kopia ma uratować lokalny układ bez zapisu oryginału.
        if(find('.wb-error').hidden)await actions.flush()
        await actions.create({...state,title})
      })
      case 'retry':return actions.flush().catch(()=>{})
      case 'restore':return confirmAction('Przywrócić kampanię?',ctx.title+' · Kampania wróci z archiwum. Spróbuję ponownie zapisać tablicę.','Przywróć',async()=>{
        await ctx.api('/api/campaign',{id:ctx.scope,archived:false})
        await actions.flush()
      })
      case 'card':case 'note':case 'image':return add(key)
      case 'connect':return joining?select():select('node',item?.kind?item.id:undefined,true)
      case 'undo':return travel(undo,redo)
      case 'redo':return travel(redo,undo)
      case 'screen':return attachCards(ctx,materials())
      case 'single':return attachCards(ctx,[card(item)])
      case 'timeline':return ctx.go('timeline',item.cardId)
      case 'out':case 'in':return pan(zoomAt(view,key==='in'?1.25:.8,width()/2,height()/2))
      case 'fit':return fit()
      case 'find':return locate()
      case 'expand':return expand()
      case 'clear':return select()
      case 'remove':return remove()
      case 'edit':return edit(item)
      case 'preview':return peek(item)
    }
  }
  el.onclick=e=>{
    const b=e.target.closest('[data-node],[data-edge],[data-wb]')
    if(!b){if(stage.contains(e.target))select();return}
    const {node,edge,wb}=b.dataset
    if(node||edge)activate(node?'node':'edge',node||edge)
    else act(wb)
  }
  stage.ondblclick=e=>{
    const item=selection()
    if(item&&!joining&&e.target.closest('[data-node],[data-edge]'))peek(item)
  }
  function keydown(e){
    if(document.querySelector('dialog[open]')||dragStart||e.defaultPrevented)return
    if(e.key==='Escape'){
      if(selected||joining)select()
      else if(el.classList.contains('wb-full'))expand()
    }
    if(e.key==='Delete'&&!joining)remove()
    if(e.ctrlKey||e.metaKey){
      const k=e.key.toLowerCase()
      if(k==='z'||k==='y'){
        e.preventDefault()
        act(e.shiftKey||k==='y'?'redo':'undo')
      }
    }
  }
  const moving=bindGestures(stage,{
    view:()=>view,pan,position:nodeById,
    move(node,x,y){
      if(!dragStart)dragStart=structuredClone(state)
      node.x=clamp(x)
      node.y=clamp(y)
      Object.assign(nodeElements.get(node.id).style,{left:node.x+'px',top:node.y+'px'})
      for(const edge of state.edges)if(edge.from===node.id||edge.to===node.id)drawEdge(edge,paths.get(edge.id))
    },
    finish(){
      if(dragStart)remember(dragStart)
      dragStart=null
    }
  })
  document.addEventListener('keydown',keydown)
  window.addEventListener('resize',fit)
  render()
  status('saved')
  paint(el)
  if(view)pan(view)
  else fit()
  return {
    busy:()=>moving()||joining,
    state:()=>structuredClone(dragStart||state),view:()=>view,status,
    refresh(){
      // Zmiana wpisów poza tablicą nie zeruje historii, przybliżenia ani zaznaczenia.
      for(const node of state.nodes){
        if(node.kind!=='card')continue
        const old=nodeElements.get(node.id)
        old.insertAdjacentHTML('afterend',face(node,card(node)))
        const next=old.nextElementSibling
        old.remove()
        nodeElements.set(node.id,next)
        paint(next)
      }
      control('screen').disabled=!materials().length
      select(selected?.type,selected?.id)
    },
    stop(){
      document.removeEventListener('keydown',keydown)
      window.removeEventListener('resize',fit)
      el.classList.remove('wb-workspace','wb-full')
      el.onclick=null
    }
  }
}
