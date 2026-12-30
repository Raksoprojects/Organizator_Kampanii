import {esc,icon,dialog,confirmAction,categories,excerpt,clean} from './common.js'
import {planTravel} from './atlas-travel.js'
import {fold} from './links.js'
import {editFeature,editScale} from './atlas-forms.js'
import {atlasCamera} from './atlas-camera.js'
import {groupPins} from './atlas-clusters.js'
import {openPlaces} from './places.js'
import {saveAtlas} from './atlas-save.js'
import {routeDistance,validMapPoint,validRegion} from './atlas-model.js'
import {glyph,color,lengthText,areaText,line,region,pin,legendRow,place} from './atlas-drawing.js'
import {previewCard} from './screen-card.js'
import {attachCards,isMaterial} from './screen-plan.js'

const button=(key,symbol,label,short=false)=>`<button data-at="${key}" title="${label}" aria-label="${label}">${icon(symbol)}${short?'':'<span>'+label+'</span>'}</button>`
const collection=key=>key?.[0]==='r'?'mapRoutes':'markers'
const layersName=f=>f.layer||'Domyślna'
const isPath=f=>!!f.points&&f.kind!=='region'
const pathName=f=>!isPath(f)?'':f.stage==='travelled'?'Przebyta trasa':f.stage==='planned'?'Planowana trasa':'Trasa'
const defaultHint='Wybierz pinezkę, trasę lub obszar. Przeciągnij, aby przesunąć mapę.'
const strokes='viewBox="0 0 1000 1000" preserveAspectRatio="none" fill="none" stroke-linecap="round" stroke-linejoin="round"'

function descriptionOf(card){
  if(!card||card.kind==='mapa')return ''
  // Lokacje z Obsidiana mają często pierwsze zdanie w bloku „W skrócie”.
  if(card.kind==='lokacja'&&!card.meta?.tylko_mg&&!card.summary&&!card.appearance){
    const intro=card.body?.match(/^>\s*\[!info\][ \t]+W skrócie[ \t]*\r?\n>[ \t]*([^\r\n]+)/im)?.[1]
    if(intro&&!intro.includes('🔒')){
      const text=clean(intro)
      return text.length>200?text.slice(0,198)+'…':text
    }
  }
  return excerpt(card)
}

function markup(entry,images,inline){
  return `<section class="atlas-work">
    ${inline?`<div class="atlas-heading">
      <div><button class="bare" data-at="library">${icon('arrow-left')} Atlas</button><h1>${esc(entry.title)}</h1></div>
      <div>${button('entry','book-open','Karta mapy')}${button('plan','panels-top-left','Na ekran MG')}</div></div>`:''}
    <div class="atlas-bar">
      ${images.length>1?`<select aria-label="Plansza" data-board>${images.map((p,i)=>`<option value="${i}">${i+1} · ${esc(p.caption||'Plansza '+(i+1))}</option>`).join('')}</select>`:''}
      <button data-add aria-label="Dodaj pinezkę" aria-pressed="false">${icon('map-pin-plus')}Pinezka</button>
      ${button('party','users','Drużyna')}${button('route','route','Trasa')}${button('region','pentagon','Obszar')}${button('measure','ruler','Pomiar')}${button('scale','scaling','Skala')}${button('travel','footprints','Podróż')}
      ${button('places','book-open-text','Kompendium')}
      <div>${button('labels','tags','Etykiety',true)}${button('expand','maximize','Pełny ekran',true)}</div>
    </div>
    <div class="atlas-inherit" hidden>Oglądasz mapę wspólnego świata. Zapis utworzy osobną wersję dla tej kampanii.</div>
    <div class="atlas-actions" hidden></div>
    <div class="atlas-grid">
      <div class="atlas-map">
        <div class="maparea">
          <div class="atlas-surface"><div class="mapframe">
            <img draggable="false" alt="">
            <svg class="atlas-lines" ${strokes}></svg>
            <div class="mapdots"></div>
            <div class="atlas-draft"></div>
          </div></div>
          <div class="atlas-noimage">Nie udało się wczytać obrazu. Sprawdź galerię na karcie mapy.</div>
          <div class="atlas-zoom"><button data-zoom="-1" aria-label="Pomniejsz">${icon('minus')}</button>
            <button data-zoom="0" title="Dopasuj do okna">100%</button>
            <button data-zoom="1" aria-label="Powiększ">${icon('plus')}</button></div>
          <div class="atlas-units"></div>
        </div>
        <div class="atlas-hint" role="status"></div>
        <div class="atlas-selected" hidden></div>
      </div>
      <aside class="atlas-side panel">
        <header><h2>Warstwy</h2><small>${icon('lock-keyhole')} Tylko MG</small></header>
        <div class="atlas-layers"></div>
        <select data-path-filter aria-label="Filtruj trasy">
          <option value="all">Wszystkie trasy</option>
          <option value="travelled">Przebyte trasy</option>
          <option value="planned">Planowane trasy</option>
          <option value="neutral">Trasy bez oznaczenia</option>
        </select>
        <input aria-label="Szukaj na planszy" type="search" placeholder="Szukaj na planszy…">
        <div class="maplegend"></div>
      </aside>
    </div>
  </section>`
}

export function atlas(entry,ctx,host,anchor=''){
  const images=(entry.images||[]).filter((img,i,all)=>all.findIndex(p=>p.file===img.file)===i)
  if(!images.length)return ctx.edit(entry)
  const html=markup(entry,images,!!host)
  const d=host||dialog(entry.title,html)
  if(host)d.innerHTML=html
  else d.classList.add('atlas')
  const get=sel=>d.querySelector(sel),work=get('.atlas-work'),frame=get('.mapframe')
  const board=get('[data-board]'),stage=get('.maparea'),search=get('.atlas-side input')
  const pathFilter=get('[data-path-filter]')
  const status=get('[role=status]'),actions=get('.atlas-actions'),selection=get('.atlas-selected')
  const hide=new Set()
  let current=entry,selected=anchor,mode='',points=[],relocating,redrawing,labels=false,busy=false
  let vertex=-1,history=[],newPlace
  const feature=key=>key?current[collection(key)]?.[Number(key.slice(1))]:null
  const target=f=>f?.target&&ctx.index?.byId.get(f.target)
  const submap=f=>{
    const m=f?.mapTarget&&ctx.index?.byId.get(f.mapTarget)
    return m?.kind==='mapa'&&!m.deleted&&m.images?.length&&m.id!==current.id?m:null
  }
  const inherited=()=>current.scope==='world'&&ctx.scope&&ctx.scope!=='world'
  let image=images.find(img=>img.file===feature(anchor)?.file)||images[0]
  const scale=()=>current.mapScales?.find(s=>s.file===image.file)
  let hdSize,clusters=[],lastPins
  const camera=atlasCamera(stage,()=>{
    // Proporcje wczytanego obrazu wpływają na miary tras i powierzchni.
    if(current.mapRoutes?.some(r=>r.file===image.file)||points.length)render()
    if(selected)locate(selected)
  },(width,height)=>{
    hdSize={width,height}
    if(renderPins())drawIcons(get('.mapdots'))
  })
  const drawIcons=root=>window.lucide.createIcons({root})
  const length=pts=>lengthText(pts,camera.aspect(),scale())
  const area=pts=>areaText(pts,camera.aspect(),scale())
  const measure=f=>f.kind==='region'?area(f.points):length(f.points)
  const passes=item=>!isPath(item)||pathFilter.value==='all'||pathFilter.value===(item.stage||'neutral')
  const visible=item=>item.file===image.file&&!hide.has(item.layer||'')&&passes(item)
  const list=()=>['markers','mapRoutes'].flatMap(field=>(current[field]||[]).map((item,i)=>({item,key:(field==='markers'?'m':'r')+i})))
    .filter(x=>x.item.file===image.file)
  const layers=()=>[...new Set(list().map(x=>x.item.layer||''))]
  const party=()=>list().find(x=>x.item.symbol==='party')
  let preview
  function showBrief(placeId,host){
    if(!ctx.api)return
    if(preview?.id!==placeId)preview={id:placeId,read:ctx.api('/api/places?brief=1&id='+encodeURIComponent(placeId))}
    preview.read.then(info=>{
      if(!host.isConnected||!info?.name)return
      const title=[info.name,info.type,info.parent].filter(Boolean).join(' · ')
      const source=[info.source,info.page&&'s. '+info.page].filter(Boolean).join(' · ')
      let summary=clean(info.summary||'')
      if(summary.length>185)summary=summary.slice(0,185).replace(/\s+\S*$/,'')+'…'
      host.innerHTML=`<strong>${esc(title)}</strong>${summary?`<p>${esc(summary)}</p>`:''}<small>${esc(source)}${source?' · ':''}Materiały MG · ${esc(info.count)}</small>`
    }).catch(()=>{if(host.isConnected)host.textContent='Kompendium chwilowo niedostępne.';if(preview?.id===placeId)preview=null})
  }
  const atPoint=p=>list().find(({item})=>visible(item)&&item.x===p.x&&item.y===p.y&&!['hero','party'].includes(item.symbol))?.item
  function journey(pts){
    if(!pts?.length)return planTravel(ctx)
    const city=p=>{
      const marker=atPoint(p)
      const entry=target(marker)
      return entry?.kind==='lokacja'?entry.title:marker?.label||''
    }
    return planTravel(ctx,{points:pts.length,from:city(pts[0]),to:city(pts.at(-1)),unit:scale()?.unit,
      distance:scale()?routeDistance(pts,camera.aspect(),scale().perWidth):null})
  }
  function locate(key){
    const item=feature(key)
    if(!item)return
    if(!item.points)return camera.focus(item,camera.localScale())
    const xs=item.points.map(p=>p.x),ys=item.points.map(p=>p.y)
    const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2
    const extent=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
    camera.focus({x,y},Math.min(hdSize?camera.localScale():3,Math.max(1,.8/extent)))
  }
  function renderPins(){
    const pins=list().filter(x=>visible(x.item)&&!x.item.points)
    clusters=groupPins(pins,hdSize?.width,hdSize?.height)
    const html=clusters.map((group,i)=>{
      const {item,key}=group[0]
      if(group.length===1)return pin(item,key,selected,labels)
      const title=esc(group.map(r=>r.item.label).join(' · '))
      return `<button type="button" class="atlas-pin atlas-bundle" data-group="${i}" style="${place(item)}"
        title="${title}" aria-label="Wybierz miejsce · ${title}">${group.length}</button>`
    }).join('')
    if(html===lastPins)return false
    lastPins=html
    get('.mapdots').innerHTML=html
    return true
  }
  function choosePin(group){
    const box=dialog('Miejsca w okolicy',`<div class="stack">${group.map(({item},i)=>
      `<button data-choice="${i}">${icon(glyph(item))}${esc(item.label)}</button>`).join('')}</div>`)
    for(const b of box.querySelectorAll('[data-choice]'))b.onclick=()=>{
      const {item,key}=group[Number(b.dataset.choice)]
      box.close()
      if(!mode)return select(key,true)
      camera.focus(item,camera.localScale())
      mark({x:item.x,y:item.y}).catch(err=>{status.textContent=err.message})
    }
  }
  const pageSize=40
  let legendLimit=pageSize,previousLegend
  function legend(){
    const query=fold(search.value.trim())
    const matches=list().filter(({item})=>visible(item)&&(!query||fold([item.label,item.layer,item.note,pathName(item),target(item)?.title,submap(item)?.title].join(' ')).includes(query)))
    const box=get('.maplegend')
    const rows=matches.slice(0,legendLimit)
    const titles=rows.map(({item:f})=>{
      const type=isPath(f)?[pathName(f),measure(f)].filter(Boolean).join(' · '):f.points?measure(f)||'Obszar':categories[target(f)?.kind]?.[2]||'Pinezka'
      return type+' · '+layersName(f)
    })
    if(matches.length&&previousLegend?.total===matches.length&&rows.length===previousLegend.rows.length&&
       rows.every(({item,key},i)=>previousLegend.rows[i].item===item&&previousLegend.rows[i].key===key&&previousLegend.titles[i]===titles[i])){
      for(const b of box.querySelectorAll('[data-find]')){
        const active=b.dataset.find===selected
        if((b.getAttribute('aria-pressed')==='true')===active)continue
        b.setAttribute('aria-pressed',String(active))
        b.parentElement.classList.toggle('selected',active)
      }
      return
    }
    previousLegend={total:matches.length,rows,titles}
    box.innerHTML=rows.map((row,i)=>legendRow(row,selected,titles[i])).join('')||
      `<p class="muted">${list().length?'Brak widocznych wyników.':'Dodaj pierwszą pinezkę lub wytycz trasę.'}</p>`
    if(matches.length>rows.length)box.insertAdjacentHTML('beforeend',
      `<button data-at="more" class="atlas-more">Pokaż więcej · ${rows.length} z ${matches.length}</button>`)
    drawIcons(box)
  }
  function render(){
    get('.atlas-inherit').hidden=!inherited()
    get('[data-at=party]').title=party()?'Pokaż drużynę na tej planszy':'Zaznacz pozycję drużyny'
    const visibleItems=list().filter(x=>visible(x.item))
    pathFilter.hidden=!list().some(({item})=>isPath(item))
    if(pathFilter.hidden)pathFilter.value='all'
    const counts=new Map()
    for(const {item} of list()){
      const layer=item.layer||''
      counts.set(layer,1+(counts.get(layer)||0))
    }
    const names=[...counts.keys()]
    get('.atlas-layers').innerHTML=names.map((name,i)=>`<button data-layer="${i}" aria-pressed="${!hide.has(name)}">
      ${icon(hide.has(name)?'eye-off':'eye')}<span>${esc(name||'Domyślna')}</span><small>${counts.get(name)}</small></button>`).join('')||
      '<small>Nadaj nazwę warstwie podczas zapisywania oznaczenia.</small>'
    const chosen=feature(selected)
    if(!chosen||!visible(chosen))selected=''
    const parts=visibleItems.filter(x=>x.item.points&&x.key!==redrawing)
    // Najpierw obszary, aby trasy i pinezki pozostały klikalne również wewnątrz nich.
    get('.atlas-lines').innerHTML=parts.filter(x=>x.item.kind==='region')
      .map(({item,key})=>region(item,key,selected===key)).join('')+
      parts.filter(x=>x.item.kind!=='region').map(({item,key})=>line(item.points,color(item),key,item.label,selected===key,item.stage)).join('')
    renderPins()
    const units=scale()
    get('.atlas-units').textContent=units?'Szerokość · '+Number(units.perWidth.toPrecision(5)).toLocaleString('pl-PL',{maximumSignificantDigits:5})+' '+units.unit:''
    get('[data-at=labels]').setAttribute('aria-pressed',String(labels))
    selection.hidden=!selected||!!mode
    if(!selection.hidden){
      const f=feature(selected),linked=target(f),local=submap(f)
      const description=descriptionOf(linked)
      const here=['party','hero'].includes(f.symbol)?atPoint(f)?.label:''
      selection.innerHTML=`<div><div><h3>${icon(glyph(f))}${esc(f.label)}</h3>
        <small>${esc([pathName(f),layersName(f),here,f.points&&(measure(f)||'Brak skali'),linked?.title||(f.target?'Karta niedostępna':''),local?.title||(f.mapTarget?'Mapa niedostępna':'')].filter(Boolean).join(' · '))}</small></div>
        ${button('unselect','x','Zamknij szczegóły',true)}</div>
        ${description&&description!==f.note?`<p>${esc(description)}</p>`:''}
        ${f.note?`<p>${esc(f.note)}</p>`:''}${f.placeId?'<section class="atlas-place-brief"></section>':''}<footer>
        ${f.placeId?button('read-place','book-open-text','Kompendium miejsca'):''}
        ${linked?button('preview','eye','Podgląd')+button('open',linked.kind==='mapa'?'map':'arrow-up-right',linked.kind==='mapa'?'Otwórz mapę':'Otwórz kartę'):''}
        ${local&&local.id!==linked?.id?button('local','map',linked?.kind==='mapa'?'Druga mapa':'Otwórz mapę'):''}
        ${f.points&&f.kind!=='region'?button('journey','footprints','Oblicz podróż'):''}
        ${isPath(f)&&f.stage!=='travelled'?button('arrive','flag','Zakończ podróż'):''}
        ${!f.points&&f.symbol!=='party'?button('here','users','Drużyna tutaj'):''}
        ${button('edit','pencil','Edytuj')}${f.kind==='region'?button('redraw','pentagon','Zmień granice'):f.points?button('redraw','route','Zmień przebieg'):button('move','move','Przenieś')}
        ${!f.points&&!['hero','party'].includes(f.symbol)?button('link-place','link-2',f.placeId?'Zmień miejsce':'Połącz z kompendium'):''}
        ${f.placeId?button('unlink-place','unlink','Odłącz'):''}</footer>`
      if(f.placeId)showBrief(f.placeId,get('.atlas-place-brief'))
    }else selection.innerHTML=''
    legend()
    draft()
    drawIcons(work)
  }
  function draft(){
    const multi=['route','region','measure','scale'].includes(mode)
    const polygon=mode==='region'
    const shape=polygon&&points.length>=3
    const len=polygon?area(points):length(points)
    const info={pin:newPlace?'Wskaż na mapie miejsce „'+newPlace.name+'”.':'Wskaż miejsce na mapie.',move:'Wskaż nowe położenie pinezki.',party:'Wskaż miejsce drużyny. Możesz kliknąć pinezkę lokacji.',
      route:'Klikaj kolejne punkty trasy. Możesz wskazać istniejącą pinezkę.',
      region:vertex>=0?'Wskaż nowe miejsce punktu '+(vertex+1)+' lub usuń go.':shape?
        'Wybierz numer, aby przesunąć punkt. Kliknij + na granicy, aby wstawić nowy.':'Zaznacz co najmniej trzy punkty obszaru.',
      measure:scale()?'Wskaż punkty, a następnie wybierz „Oblicz podróż”.':'Kliknij dwie pinezki, aby sprawdzić tabelę. Do pomiaru na planszy potrzebna jest skala.',
      scale:'Wskaż dwa punkty, między którymi znasz odległość.'}
    status.textContent=info[mode]||defaultHint
    frame.classList.toggle('adding',!!mode)
    get('[data-add]').setAttribute('aria-pressed',String(mode==='pin'))
    for(const name of ['party','route','region','measure','scale'])get('[data-at='+name+']').setAttribute('aria-pressed',String(mode===name))
    if(board)board.disabled=points.length>0
    actions.hidden=!mode
    actions.innerHTML=multi?`<strong>${points.length} pkt${len?' · '+esc(len):''}</strong>
      <button data-at="undo" aria-label="Cofnij punkt" ${!points.length&&!history.length?'disabled':''}>${icon('undo-2')}</button>
      ${vertex<0?'':button('remove-vertex','trash-2','Usuń punkt')}
      ${mode==='scale'?'':`<button data-at="finish" class="primary" ${points.length<(polygon?3:2)?'disabled':''}>${polygon?'Zapisz obszar':mode==='route'?'Zapisz trasę':'Zachowaj jako trasę'}</button>`}
      ${points.length>=2&&['route','measure'].includes(mode)?button('journey','footprints','Oblicz podróż'):''}
      ${button('cancel','x','Anuluj')}`:mode?button('cancel','x','Anuluj'):''
    get('.atlas-draft').innerHTML=multi?`<svg ${strokes}>${shape?region({points,color:'#15565e',opacity:25}):line(points,'#283f54')}</svg>`+
      points.map((p,i)=>{
        if(!polygon)return `<i style="${place(p)}">${i+1}</i>`
        const q=points[(i+1)%points.length]
        const mid={x:(p.x+q.x)/2,y:(p.y+q.y)/2}
        const insert=shape&&points.length<200&&vertex===-1?
          `<button data-between="${i}" style="${place(mid)}" aria-label="Wstaw punkt za ${i+1}">+</button>`:''
        return insert+`<button data-vertex="${i}" aria-label="Punkt ${i+1}" aria-pressed="${vertex===i}" style="${place(p)}">${i+1}</button>`
      }).join(''):''
    drawIcons(actions)
  }
  function reset(){
    newPlace=undefined
    points=[]
    vertex=-1
    history=[]
    relocating=redrawing=undefined
    mode=''
  }
  function cancel(){
    reset()
    render()
  }
  function guard(next){
    if(!points.length)return next()
    confirmAction('Porzucić szkic?','Niezapisane punkty znikną z mapy.','Porzuć',next)
  }
  function begin(next,key){
    guard(()=>{
      reset()
      mode=next
      if(next==='pin')newPlace=key
      if(next==='move')relocating=key
      if((next==='route'||next==='region')&&key){
        redrawing=key
        points=[...feature(key).points]
      }
      render()
    })
  }
  async function commit(patch){
    busy=true
    work.inert=true
    try{
      if(inherited()){
        const proceed=await new Promise(resolve=>{
          const confirm=confirmAction('Utworzyć wersję kampanii?',
            'Zmiana zostanie zapisana tylko w kampanii „'+ctx.title+'”. Ta wersja mapy przestanie pobierać późniejsze zmiany ze wspólnego świata.',
            'Utwórz wersję',()=>resolve(true))
          confirm.addEventListener('close',()=>resolve(false),{once:true})
        })
        if(!proceed)throw Error('Zapis anulowany. Wspólna mapa pozostała bez zmian.')
      }
      const saved=await saveAtlas(ctx,current,patch)
      if(ctx.latestIndex)Object.assign(ctx,ctx.latestIndex())
      current=saved.entry
      if(selected&&saved.index!=null)selected=selected[0]+saved.index
      reset()
      render()
      status.textContent='Zapisano zmiany na mapie.'
    }finally{busy=false;work.inert=false}
  }
  function change(item,key){
    const isRoute=!!item.points
    const field=isRoute?'mapRoutes':'markers'
    const items=[...(current[field]||[])]
    const index=key?Number(key.slice(1)):items.length
    const save=async next=>{
      const list=[...items]
      if(next)list[index]=next
      else list.splice(index,1)
      const old=selected
      selected=next?(isRoute?'r':'m')+index:''
      const restoreLayer=next&&hide.delete(next.layer||'')
      const filter=pathFilter.value
      if(next&&!passes(next))pathFilter.value='all'
      try{await commit({[field]:list})}
      catch(e){if(restoreLayer)hide.add(next.layer||'');pathFilter.value=filter;selected=old;throw e}
    }
    editFeature(ctx,current,item,{isRoute,existing:!!key,layers:layers(),onSave:save,onDelete:()=>save(null)})
  }
  function arrive(route){
    if(!isPath(route)||route.stage==='travelled')return
    const start=route.points[0],end=route.points.at(-1),group=party()
    const name=p=>atPoint(p)?.label||'Punkt na mapie'
    const box=dialog('Zakończ podróż',`<p>Oznacz trasę <strong>${esc(route.label)}</strong> jako przebytą i ustaw drużynę na wybranym końcu.</p>
      <fieldset class="atlas-arrival"><legend>Gdzie zatrzymali się bohaterowie?</legend>
        <label><input type="radio" name="destination" value="end" checked><span>${esc(name(end))}<small>Koniec trasy</small></span></label>
        <label><input type="radio" name="destination" value="start"><span>${esc(name(start))}<small>Początek trasy · powrót</small></span></label>
      </fieldset>
      <p class="muted">Zmiana dotyczy tej planszy. Powiązana sesja i wydarzenia na osi czasu zachowają swój status.</p>
      <p class="error" role="alert"></p>
      <div class="row end"><button data-cancel>Anuluj</button><button class="primary" data-ok>${icon('flag')}Potwierdź przybycie</button></div>`)
    box.querySelector('[data-cancel]').onclick=()=>box.close()
    box.oncancel=e=>{if(box.inert)e.preventDefault()}
    box.querySelector('[data-ok]').onclick=async()=>{
      if(box.inert)return
      box.inert=true
      const dest=box.querySelector('[name=destination]:checked').value==='start'?start:end
      const mapRoutes=current.mapRoutes.map(f=>f===route?{...f,stage:'travelled'}:f)
      const markers=[...(current.markers||[])]
      const i=group?markers.indexOf(group.item):markers.length
      markers[i]={...(markers[i]||{file:image.file,label:'Drużyna',layer:'Bohaterowie',symbol:'party',color:'#235943',target:''}),x:dest.x,y:dest.y}
      const filter=pathFilter.value,layer=markers[i].layer||''
      const restoreLayer=hide.delete(layer)
      if(filter!=='all')pathFilter.value='travelled'
      try{
        if(!current.mapRoutes.includes(route)||list().filter(x=>x.item.symbol==='party').length>1)
          throw Error('Sprawdź przebieg trasy i pozycję drużyny na planszy.')
        await commit({mapRoutes,markers})
        box.close()
        camera.focus(dest,camera.localScale())
        status.textContent='Trasa przebyta. Drużyna dotarła do celu · '+name(dest)+'.'
      }catch(err){
        if(restoreLayer)hide.add(layer)
        pathFilter.value=filter
        box.inert=false
        box.querySelector('.error').textContent=err.message
      }
    }
  }
  function calibrate(){
    const width=routeDistance(points,camera.aspect())
    if(!width){
      points.pop();draft()
      status.textContent='Wskaż inny punkt na wczytanej mapie.'
      return
    }
    const save=next=>{
      const mapScales=(current.mapScales||[]).filter(s=>s.file!==image.file)
      if(next)mapScales.push(next)
      return commit({mapScales})
    }
    const box=editScale(scale()||{file:image.file},{width,onSave:save,onDelete:()=>save(null)})
    box.addEventListener('close',()=>{if(mode==='scale')cancel()})
  }
  function undo(){
    vertex=-1
    if(history.length)points=history.pop()
    else points.pop()
    draft()
  }
  function revise(index,count,...replacement){
    history.push([...points])
    if(history.length>200)history.shift()
    points.splice(index,count,...replacement)
    vertex=-1
    draft()
  }
  async function mark(p){
    if(!validMapPoint(p))return
    if(mode==='party'){
      cancel()
      return change({...p,file:image.file,label:'Drużyna',layer:'Bohaterowie',symbol:'party',color:'#235943'})
    }
    if(mode==='pin'){
      const place=newPlace
      cancel()
      return change({...p,file:image.file,...(place?{placeId:place.id,label:place.name,layer:'Kompendium',symbol:'pin',color:'#235961'}:{})})
    }
    if(mode==='move'){
      const markers=[...current.markers],i=Number(relocating.slice(1))
      markers[i]={...markers[i],...p}
      selected=relocating
      return commit({markers})
    }
    if(mode==='region'&&vertex>=0)return revise(vertex,1,p)
    if(points.length>=200){status.textContent='Osiągnięto limit 200 punktów.';return}
    const last=points.at(-1)
    if(last&&p.x===last.x&&p.y===last.y){status.textContent='Wybierz inny punkt.';return}
    if(mode==='region')return revise(points.length,0,p)
    points.push(p)
    draft()
    if(mode==='scale'&&points.length===2)calibrate()
  }
  function select(key,center=false){
    if(mode)return
    selected=key
    render()
    if(center)locate(key)
    if(key)selection.scrollIntoView?.({block:'nearest'})
  }
  function load(){
    hdSize=null
    legendLimit=pageSize
    if(board)board.value=String(images.indexOf(image))
    camera.load(image,current.title)
    render()
  }
  function full(on){
    work.classList.toggle('atlas-full',on)
    const b=get('[data-at=expand]')
    b.title=on?'Zamknij pełny ekran':'Pełny ekran'
    b.setAttribute('aria-label',b.title)
    b.innerHTML=icon(on?'minimize':'maximize')
    drawIcons(b)
  }
  search.oninput=()=>{legendLimit=pageSize;legend()}
  pathFilter.onchange=render
  if(board)board.onchange=()=>{
    if(points.length){board.value=String(images.indexOf(image));return}
    image=images[Number(board.value)]
    selected=search.value=''
    pathFilter.value='all'
    reset()
    hide.clear()
    load()
  }
  const go=(dest,id)=>{
    if(!host)d.close()
    ctx.go(dest,id)
  }
  function showPlaces(at,f){
    const key=selected
    const link=at==='link-place'
    const setPlace=async p=>{
      const markers=[...current.markers],i=Number(key.slice(1))
      if(markers[i]!==f)throw Error('Pinezka się zmieniła. Otwórz ją ponownie.')
      markers[i]={...f}
      if(p)markers[i].placeId=p.id
      else delete markers[i].placeId
      await commit({markers})
    }
    if(at==='unlink-place')return confirmAction('Odłączyć miejsce?', 'Pinezka i jej notatka pozostaną na mapie.','Odłącz',()=>setPlace(null))
    guard(()=>{
      if(mode)cancel()
      openPlaces(ctx,{map:current,file:image.file,id:at==='places'?undefined:f?.placeId,
        query:link&&!f.placeId?f.label:'',
        attach:link?setPlace:null, mark:link?null:p=>begin('pin',p),card:id=>go('entry',id),
        jump:(map,i)=>{
          if(current.id!==map.id){
            if(!host)d.close()
            return ctx.atlas(map,i)
          }
          const item=current.markers[i]
          if(item.file!==image.file){
            image=images.find(sheet=>sheet.file===item.file)
            selected='m'+i
            hide.clear()
            load()
          }
          hide.delete(item.layer||'')
          search.value=''
          select('m'+i,true)
        }})
    })
  }
  async function click(e){
    if(busy)return
    const action=e.target.closest('button,[data-feature]')
    if(action?.hasAttribute('data-group'))return choosePin(clusters[Number(action.dataset.group)])
    if(mode&&frame.contains(e.target)){
      if(action?.hasAttribute('data-vertex')){
        const i=Number(action.dataset.vertex)
        vertex=vertex===i?-1:i
        return draft()
      }
      if(action?.hasAttribute('data-between')){
        const i=Number(action.dataset.between)
        const p=points[i],q=points[(i+1)%points.length]
        revise(i+1,0,{x:(p.x+q.x)/2,y:(p.y+q.y)/2})
        vertex=i+1
        return draft()
      }
      const snap=feature(action?.dataset.feature)
      if(snap&&!snap.points)return mark({x:snap.x,y:snap.y})
      const {left,top,width,height}=frame.getBoundingClientRect()
      return mark({x:(e.clientX-left)/width,y:(e.clientY-top)/height})
    }
    if(!action){
      if(frame.contains(e.target))select('')
      return
    }
    const {at,zoom,feature:key,find,layer,modify,relocate}=action.dataset
    if(at==='more'){legendLimit+=pageSize;return legend()}
    if(zoom!==undefined)return camera.zoom(Number(zoom))
    if(key)return select(key)
    if(layer!==undefined){
      const name=layers()[Number(layer)]
      if(hide.has(name))hide.delete(name)
      else hide.add(name)
      return render()
    }
    if(find)return guard(()=>{reset();select(find,true)})
    if(action.hasAttribute('data-add'))return begin('pin')
    if(relocate!==undefined)return begin('move','m'+relocate)
    if(modify)return guard(()=>{cancel();change(feature(modify),modify)})
    const selectedItem=feature(selected),linked=target(selectedItem)
    switch(at){
      case 'places':case 'read-place':case 'link-place':case 'unlink-place':return showPlaces(at,selectedItem)
      case 'route':case 'region':case 'scale':return begin(at)
      case 'measure':return begin('measure')
      case 'travel':return journey(points.length>=2&&['route','measure'].includes(mode)?points:null)
      case 'journey':return journey(mode?points:selectedItem?.points)
      case 'arrive':return arrive(selectedItem)
      case 'party':{
        const group=party()
        if(!group)return begin('party')
        return guard(()=>{reset();hide.delete(group.item.layer||'');select(group.key,true)})
      }
      case 'here':{
        const group=party()
        if(group){
          hide.delete(group.item.layer||'')
          begin('move',group.key)
        }else begin('party')
        return mark({x:selectedItem.x,y:selectedItem.y})
      }
      case 'expand':return full(!work.classList.contains('atlas-full'))
      case 'labels':labels=!labels;return render()
      case 'cancel':return cancel()
      case 'undo':return undo()
      case 'remove-vertex':return revise(vertex,1)
      case 'finish':{
        if(points.length<2)return
        if(mode==='region'&&!validRegion(points)){
          status.textContent='Sprawdź granice. Punkty muszą być różne, a krawędzie nie mogą się przecinać.'
          return
        }
        const base=feature(redrawing)||{file:image.file,id:window.crypto.randomUUID()}
        return change({...base,...(mode==='region'?{kind:'region'}:{}),points:[...points]},redrawing)
      }
      case 'move':return begin('move',selected)
      case 'redraw':return begin(selectedItem.kind==='region'?'region':'route',selected)
      case 'edit':return change(selectedItem,selected)
      case 'unselect':return select('')
      case 'preview':return previewCard(linked.id,ctx)
      case 'local':return go('atlas',submap(selectedItem).id)
      case 'open':return linked.kind==='mapa'&&linked.images?.length?go('atlas',linked.id):go('entry',linked.id)
      case 'entry':case 'library':return guard(()=>{reset();at==='entry'?go('entry',current.id):go('atlas')})
      case 'plan':{
        if(points.length){status.textContent='Zakończ rysowanie lub anuluj szkic przed przejściem do planu.';return}
        const cards=[current,...list().filter(({item})=>visible(item)).map(({item})=>target(item)).filter(isMaterial)]
        return attachCards(ctx,[...new Map(cards.map(c=>[c.id,c])).values()])
      }
    }
  }
  work.onclick=e=>click(e).catch(err=>{status.textContent=err.message})
  function keyboard(e){
    if(e.isComposing||document.querySelector('dialog[open]:not(.atlas)')||e.target.matches?.('input,textarea,select'))return
    if(e.key==='Escape'){
      e.preventDefault()
      if(mode)guard(cancel)
      else if(work.classList.contains('atlas-full'))full(false)
      else if(selected)select('')
      else if(!host)d.close()
    }
    if((points.length||history.length)&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
      e.preventDefault()
      undo()
    }
  }
  const dirty=()=>!!points.length||busy
  const warn=e=>{if(dirty())e.preventDefault()}
  function stop(){
    camera.stop()
    document.removeEventListener('keydown',keyboard)
    window.removeEventListener('beforeunload',warn)
  }
  document.addEventListener('keydown',keyboard)
  window.addEventListener('beforeunload',warn)
  if(!host){
    d.addEventListener('close',stop,{once:true})
    d.querySelector('[data-close]').onclick=()=>guard(()=>d.close())
  }
  load()
  return {dirty,busy:()=>dirty()||!!mode||camera.moving(),stop,
    async flush(){throw Error(busy?'Poczekaj na zapis mapy.':'Zakończ rysowanie lub anuluj szkic na mapie.')},
    refresh(next){
      Object.assign(ctx,next)
      const updated=ctx.index.byId.get(entry.id)
      if(!updated||updated.kind!=='mapa'||!updated.images?.length)return go('atlas')
      if(updated.version!==current.version){
        if(JSON.stringify(current.images)!==JSON.stringify(updated.images))return go('atlas',entry.id)
        const previous=feature(selected)
        current=updated
        if(JSON.stringify(previous)!==JSON.stringify(feature(selected)))selected=''
        if(host)get('h1').textContent=current.title
      }
      render()
    }}
}
