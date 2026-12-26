import {esc,icon,confirmAction} from './common.js'
import {attachBoard} from './board-attach.js'
import {attachCards} from './screen-plan.js'
import {previewCard} from './screen-card.js'
import {bindGestures,zoomAt} from './board-gestures.js'
import {relationSession} from './relation-session.js'
import {relationEditor} from './relation-editor.js'
import {relationTypes,modes,isPerson} from './relation-types.js'
import {diagram,legend,neighborhood,contactPage,peer,isAvailable,W,H} from './relation-map.js'
import {compatible,inspect,chooseFocus,register} from './relation-list.js'
import {showRelationPath} from './relation-route.js'

const button=(key,symbol,title,style='')=>`<button data-rel="${key}" class="${style}">${icon(symbol)}${title}</button>`
const control=(key,symbol,title)=>`<button data-rel="${key}" title="${title}" aria-label="${title}">${icon(symbol)}</button>`
const hints={
  family:'Połącz dwie postacie jako rodzica i dziecko, rodzeństwo lub parę.',
  org:'Wskaż przywódcę, dodaj członka lub podporządkuj jedną frakcję drugiej.',
  diplomacy:'Połącz frakcje sojuszem, handlem, rywalizacją lub wrogością.',
  contacts:'Zapisz, kto komu pomógł, zlecił pracę, zawdzięcza ocalenie albo jest winien przysługę.'
}

export function showRelations(el,ctx,key=''){
  const [prefix,...parts]=key.split(':')
  let mode=Object.hasOwn(modes,prefix)?prefix:'family',focus=parts.join(':'),depth=Infinity
  let filter='',page=0,pageKey='',reveal
  function setMode(next){
    if(mode===next)return
    mode=next
    depth=mode==='contacts'?1:Infinity
    filter=''
  }
  if(mode==='contacts')depth=1
  let state,all,filtered,graph,layout,stage,observer,dragging,view,full=false
  const get=id=>ctx.index.byId.get(id)
  const find=s=>el.querySelector(s)
  const phone=window.matchMedia?.('(max-width: 720px)')
  function resizeContacts(){
    if(!state||mode!=='contacts'||depth!==1||!graph?.total)return
    // Po obrocie telefonu zachowaj na diagramie pierwszą kartę z oglądanej grupy.
    reveal=graph.ids[1]
    render()
  }
  const session=relationSession(ctx,render,()=>!!dragging?.()||!!document.querySelector('dialog[open]'))
  const route=()=>ctx.relationRoute(mode+':'+(focus||''))
  const sync=()=>session.check().catch(error=>{
    if(!ctx.active())return
    if(state)return ctx.toast(error.message)
    el.innerHTML=`<p class="error">${esc(error.message)}</p><button data-view="relations">Spróbuj ponownie</button>`
  })
  function pan(next){
    view=next
    find('.rel-sheet').style.transform=`translate(${view.x}px,${view.y}px) scale(${view.scale})`
    find('.rel-zoom output').textContent=Math.round(view.scale*100)+'%'
  }
  function fit(){
    if(!stage?.isConnected||!layout)return
    const width=stage.clientWidth||720,height=stage.clientHeight||460
    const scale=Math.min(1.12,width/layout.width,height/layout.height)
    pan({x:(width-layout.width*scale)/2,y:(height-layout.height*scale)/2,scale})
  }
  function select(id,center=false){
    if(!layout?.points.has(id))return
    focus=id
    route()
    for(const node of el.querySelectorAll('.rel-node'))node.setAttribute('aria-pressed',String(node.dataset.node===id))
    const panel=find('.rel-inspect')
    panel.innerHTML=inspect(ctx,get(id),mode,all)
    panel.scrollTop=0
    window.lucide.createIcons({root:panel})
    if(center){
      const p=layout.points.get(id)
      const scale=Math.max(view.scale,.85)
      pan({x:stage.clientWidth/2-(p.x+W/2)*scale,y:stage.clientHeight/2-(p.y+H/2)*scale,scale})
    }
  }
  function render(next=state,change){
    if(!ctx.active())return
    observer?.disconnect()
    dragging=layout=stage=undefined
    state=next
    all=state.edges.filter(e=>isAvailable(e,ctx.index.byId))
    if(change?.edge){
      const e=change.edge
      setMode(relationTypes[e.kind].mode)
      if(filter!==e.kind)filter=''
      if(e.from!==focus&&e.to!==focus)focus=e.from
    }
    filtered=all.filter(e=>relationTypes[e.kind].mode===mode&&(!filter||e.kind===filter))
    if(!compatible(mode,get(focus)))focus=filtered[0]?.from
    const entry=get(focus),n=state.edges.length+state.hidden.length
    const hasCards=ctx.entries.some(e=>compatible(mode,e))
    const key=JSON.stringify([mode,focus,filter,depth])
    if(key!==pageKey){page=0;pageKey=key}
    let pager=''
    if(entry&&mode==='contacts'&&depth===1){
      const size=phone?.matches?4:6
      graph=contactPage(focus,filtered,ctx.index.byId,page,size,change?.edge?peer(change.edge,focus):reveal)
      page=graph.page
      reveal=undefined
      if(graph.total>size)pager=`<div class="rel-pager">
        <button data-rel="prev" aria-label="Poprzednie kontakty" ${graph.start?'':'disabled'}>${icon('chevron-left')}</button>
        <span aria-live="polite">${graph.start+1===graph.end?'Kontakt '+graph.end:'Kontakty '+(graph.start+1)+'–'+graph.end} z ${graph.total}</span>
        <button data-rel="next" aria-label="Następne kontakty" ${graph.end<graph.total?'':'disabled'}>${icon('chevron-right')}</button></div>`
    }else graph=entry?neighborhood(focus,filtered,depth):{edges:[],ids:[]}
    const empty=!graph.edges.length
    const create=`${mode!=='diplomacy'?'<button data-new="bn">'+icon('user-plus')+' Nowa postać</button>':''}${mode!=='family'?'<button data-new="frakcja">'+icon('flag')+' Nowa frakcja</button>':''}`
    el.innerHTML=`<div class="rel-view${full?' rel-wide':''}">
      <header class="rel-heading"><div><div class="eyebrow">${icon('lock-keyhole')} Tylko MG · ${esc(ctx.title)}</div><h1>Rody i frakcje</h1></div>
        <div>${button('register','list','Rejestr · '+n)}${button('add','plus','Dodaj relację','primary')}</div>
      </header>
      <div class="rel-tabs">${Object.entries(modes).map(([k,t])=>`<button data-mode="${k}" aria-pressed="${k===mode}">${icon(t.icon)}${t.label}</button>`).join('')}</div>
      <div class="rel-grid">
        <section class="rel-work panel">
          <div class="rel-tools">
            ${button('pick','search',mode==='family'?'Znajdź postać':mode==='diplomacy'?'Znajdź frakcję':'Wybierz kartę')}
            <select aria-label="Zasięg relacji">${[[Infinity,'Cała sieć'],[1,'Bezpośrednie'],[2,'Do 2 kroków'],[3,'Do 3 kroków']].map(([value,label])=>`<option value="${value}" ${value===depth?'selected':''}>${label}</option>`).join('')}</select>
            ${control('full',full?'minimize':'maximize',full?'Zamknij pełny ekran':'Pełny ekran')}
          </div>
          ${mode==='contacts'?`<label class="rel-filter">Rodzaj kontaktu<select aria-label="Rodzaj kontaktu"><option value="">Wszystkie</option>${Object.entries(relationTypes).filter(([,t])=>t.mode===mode).map(([k,t])=>`<option value="${k}" ${filter===k?'selected':''}>${t.title}</option>`).join('')}</select></label>`:''}
          ${pager}
          ${empty?`<div class="rel-blank">${icon(modes[mode].icon)}<h2>${entry?esc(entry.title):modes[mode].label}</h2><p>${filter?'Ta karta nie ma kontaktów wybranego rodzaju.':hints[mode]}</p>
            ${filter?button('reset','list-filter','Pokaż wszystkie rodzaje'):''}
            <div>${create}${entry?button('add','plus','Dodaj relację','primary'):hasCards?button('pick','search','Wybierz kartę','primary'):''}</div></div>`:
          `<div class="rel-stage" aria-label="${modes[mode].label}"><div class="rel-sheet"></div></div>
            <div class="rel-status"><span>${graph.clipped?'Najbliższe ':''}Karty · ${graph.ids.length}　Relacje · ${graph.edges.length}</span>
            <div class="rel-zoom">${control('minus','minus','Oddal')}<output></output>${control('plus','plus','Przybliż')}${control('fit','scan','Dopasuj widok')}</div></div>`}
          <div class="rel-legend">${legend(mode,graph.edges)}</div>
        </section>
        <aside class="rel-inspect panel">${entry?'':`<h2>Pierwsze kroki</h2>
          <p>${hasCards?'Wybierz kartę z biblioteki lub dodaj nowy wpis.':'Utwórz karty, które chcesz połączyć.'}</p>
          <p>Wybierz „Dodaj relację”, wskaż rodzaj więzi i obie karty. Możesz dołączyć prywatną notatkę.</p>
          <p>Linki w treści wpisów pozostają na mapie powiązań. Tutaj zobaczysz tylko relacje określone przez MG.</p>`}</aside>
      </div>
      ${entry?`<footer class="rel-foot">${button('path','route','Znajdź połączenie')}${button('board','waypoints','Na tablicę')}${button('screen','panels-top-left','Na ekran MG')}<small>${empty?'Wybrana karta':'Widoczne karty · '+graph.ids.length}</small></footer>`:''}
    </div>`
    route()
    find('.rel-tools select').onchange=ev=>{depth=Number(ev.target.value);render()}
    if(mode==='contacts')find('.rel-filter select').onchange=ev=>{filter=ev.target.value;render()}
    if(entry)find('.rel-inspect').innerHTML=inspect(ctx,entry,mode,all)
    if(!empty){
      stage=find('.rel-stage')
      let narrow
      const resize=()=>{
        const portrait=stage.clientWidth>0&&stage.clientWidth<510
        if(narrow!==portrait){
          narrow=portrait
          layout=diagram(mode,focus,graph,ctx.index.byId,narrow)
          find('.rel-sheet').innerHTML=layout.html
        }
        fit()
      }
      dragging=bindGestures(stage,{view:()=>view,pan,position:()=>undefined})
      resize()
      if(window.ResizeObserver){
        observer=new window.ResizeObserver(resize)
        observer.observe(stage)
      }
    }
    window.lucide.createIcons({root:el})
  }

  function edit(initial){
    const d=relationEditor(ctx,initial,edge=>session.save({op:'save',edge}))
    d.addEventListener('close',()=>{if(d.querySelector('[role=alert]').textContent)sync()})
  }
  function changeVisibility(edge,revert){
    const local=ctx.scope!=='world'&&edge.origin!=='local'
    const title=revert?'Przywrócić wersję świata?':local?'Ukryć więź w tej kampanii?':'Usunąć relację?'
    const action=revert?'Przywróć':local?'Ukryj':'Usuń'
    const warning=revert?'W kampanii pojawi się aktualna wersja ze świata.'+(edge.origin==='override'?' Lokalna zmiana i jej notatka zostaną usunięte.':''):
      local?'Możesz przywrócić wersję świata w rejestrze.'+(edge.origin==='override'?' Lokalna zmiana i jej notatka zostaną usunięte.':''):
      ctx.scope==='world'?'Więź zniknie także z kampanii, które ją dziedziczą. Własne zmiany kampanii pozostaną.':'Karty pozostaną w bibliotece.'
    const name=id=>get(id)?.title||'Brak karty'
    const d=confirmAction(title,`${name(edge.from)} · ${relationTypes[edge.kind].title} · ${name(edge.to)}. ${warning}`,action,async()=>{
      await session.save({op:revert?'revert':'delete',id:edge.id})
    })
    d.addEventListener('close',()=>{if(d.querySelector('.error').textContent)sync()})
  }
  function dispatch(data){
    if(!ctx.active())return
    const {node,change,edge,cut,revert,rel}=data
    if(node){
      if(node===focus)return previewCard(node,ctx)
      if(depth!==Infinity||graph.clipped){if(mode==='contacts'&&depth===1)reveal=focus;focus=node;return render()}
      return select(node)
    }
    if(data.mode||data.focus){
      const next=data.mode||(data.kind?relationTypes[data.kind].mode:mode)
      if(filter&&data.kind&&data.kind!==filter)filter=''
      else if(next===mode&&layout?.points.has(data.focus)&&depth===Infinity&&!graph.clipped)return select(data.focus,true)
      if(data.focus&&next==='contacts'&&data.kind&&depth===1)reveal=focus
      if(data.focus)focus=data.focus
      else if(next!==mode&&!all.some(e=>relationTypes[e.kind].mode===next&&[e.from,e.to].includes(focus)))focus=null
      setMode(next)
      return render()
    }
    if(change||edge||cut||revert){
      const original=[...state.edges,...state.hidden].find(e=>e.id===(change||edge||cut||revert))
      if(!original)return
      if(change||edge)return edit(original)
      return changeVisibility(original,!!revert)
    }
    switch(rel){
      case 'add':return edit(mode==='org'&&isPerson(get(focus))?{to:focus,kind:'member'}:{from:focus,kind:filter||modes[mode].kind})
      case 'register':return register(ctx,state,dispatch)
      case 'prev':page--;return render()
      case 'next':page++;return render()
      case 'reset':filter='';return render()
      case 'pick':return chooseFocus(ctx,mode,filtered,dispatch)
      case 'fit':return fit()
      case 'plus':case 'minus':return pan(zoomAt(view,rel==='plus'?1.25:.8,stage.clientWidth/2,stage.clientHeight/2))
      case 'full':full=!full;return render()
      case 'peek':return previewCard(focus,ctx)
      case 'board':return attachBoard(ctx,graph.ids.map(get),graph.edges)
      case 'screen':return attachCards(ctx,graph.ids.map(get))
      case 'path':return showRelationPath(ctx,all,focus)
    }
  }
  function onKey(e){
    if(e.key==='Escape'&&full&&!document.querySelector('dialog[open]')){full=false;render()}
  }
  el.onclick=e=>{
    const action=e.target.closest('button,[data-edge]')
    if(action&&el.contains(action))dispatch(action.dataset)
  }
  document.addEventListener('keydown',onKey)
  phone?.addEventListener('change',resizeContacts)
  el.innerHTML='<p class="muted">Wczytuję relacje…</p>'
  sync()
  return {...session,dirty:()=>false,flush:()=>Promise.resolve(),
    refresh(next){Object.assign(ctx,next);if(state)render()},
    stop(){observer?.disconnect();phone?.removeEventListener('change',resizeContacts);document.removeEventListener('keydown',onKey);session.stop()}
  }
}
