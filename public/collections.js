import {categories,esc,icon,confirmAction,dialog} from './common.js'
import {fold} from './links.js'
import {lookup} from './views.js'
import {sourceFolders,breadcrumbs,branchIds,copyBranch,addCards,moveFolder,removeFolder,moveCard,removeCard} from './collection-model.js'
import {folderDialog} from './collection-form.js'
import {pickCards} from './collection-picker.js'
import {assignCollections} from './collection-links.js'
import {previewCard} from './screen-card.js'
import {isMaterial,attachCards,materialLimit} from './screen-plan.js'

const button=(key,glyph,label,cls='')=>`<button data-toc="${key}" class="${cls}">${icon(glyph)}${esc(label)}</button>`
const tool=(key,glyph,label,disabled=false)=>`<button data-toc="${key}" class="bare" title="${esc(label)}" aria-label="${esc(label)}" ${disabled?'disabled':''}>${icon(glyph)}</button>`
const draw=root=>window.lucide.createIcons({root})
const sourceKey=id=>id.startsWith('src:')
const plainKey=src=>src?'src:':'empty:'
const plainName=src=>src?'Bez folderu':'Bez kategorii'

export function showCollections(el,ctx,initial=''){
  const get=selector=>el.querySelector(selector)
  let state,dead=false,saving=false,serial=0,source=false,chosen='',reorder=false
  let sources=sourceFolders(ctx.entries),expanded=new Set(),drag,shown=[],limit=50
  const url='/api/collections?scope='+encodeURIComponent(ctx.scope)
  const active=()=>!dead&&ctx.active?.()!==false
  const current=()=>source?sources:state.folders
  const folder=()=>current().find(f=>f.id===chosen)
  const available=id=>ctx.index.byId.has(id)&&!ctx.index.byId.get(id).deleted
  const visible=ids=>ids.filter(available)
  const notify=err=>ctx.toast(err.message)
  const unfiled=()=>{
    const assigned=new Set(current().flatMap(f=>f.entries))
    return ctx.entries.filter(e=>!assigned.has(e.id)).map(e=>e.id)
  }
  const members=(id,nested)=>{
    if(id===plainKey(source))return unfiled()
    if(nested){
      const branch=branchIds(current(),id)
      return [...new Set(current().filter(f=>branch.has(f.id)).flatMap(f=>f.entries))]
    }
    return folder()?.entries||[]
  }
  function choose(id,reset=true){
    source=sourceKey(id)
    const target=current().some(f=>f.id===id)||id===plainKey(source)?id:current()[0]?.id||plainKey(source)
    reset=reset||target!==chosen
    chosen=target
    for(const f of breadcrumbs(current(),chosen))expanded.add(f.id)
    if(reset){
      limit=50
      reorder=false
      get('[data-toc-query]').value=''
      get('[data-toc-kind]').value=''
      get('[data-toc-all]').checked=!!folder()&&!visible(folder().entries).length&&current().some(f=>f.parent===chosen)
    }
    ctx.collectionRoute?.(chosen)
    paint()
  }
  function tree(){
    const root=get('.toc-tree')
    const list=current(),term=fold(get('[data-toc-search]').value).trim()
    const children=new Map(),counts=new Map(),show=new Set()
    for(const f of list){
      if(!children.has(f.parent))children.set(f.parent,[])
      children.get(f.parent).push(f)
      if(term&&fold(f.title).includes(term))for(const p of breadcrumbs(list,f.id))show.add(p.id)
    }
    const count=f=>{
      const keys=new Set(visible(f.entries))
      for(const kid of children.get(f.id)||[])for(const id of count(kid))keys.add(id)
      counts.set(f.id,keys.size)
      return keys
    }
    const roots=children.get('')||[]
    roots.forEach(count)
    const row=(id,label,glyph,n,depth=0)=>{
      const kids=children.has(id),open=!!term||expanded.has(id)
      return `<div class="toc-node ${id===chosen?'is-current':''}" style="--level:${depth}" data-node="${esc(id)}">
        ${kids?`<button class="bare toc-toggle" data-toggle="${esc(id)}" aria-label="${open?'Zwiń':'Rozwiń'} ${esc(label)}" aria-expanded="${open}">${icon(open?'chevron-down':'chevron-right')}</button>`:'<i></i>'}
        <button data-folder="${esc(id)}" ${id===chosen?'aria-current="page"':''} title="${esc(label)}">${icon(glyph)}<span>${esc(label)}</span><small>${n}</small></button>
      </div>`
    }
    const branch=(item,depth)=>term&&!show.has(item.id)?'':
      row(item.id,item.title,item.icon,counts.get(item.id),depth)+
      ((term||expanded.has(item.id))?(children.get(item.id)||[]).map(k=>branch(k,depth+1)).join(''):'')
    const html=roots.map(r=>branch(r,0)).join('')
    root.innerHTML=(html||`<p class="muted">${term?'Brak pasujących nazw.':source?'Brak zaimportowanych folderów.':'Utwórz pierwszą kategorię lub skopiuj układ z importu.'}</p>`)+
      (!term||fold(plainName(source)).includes(term)?row(plainKey(source),plainName(source),'inbox',unfiled().length):'')
    draw(root)
  }
  function paint(){
    const item=folder(),children=current().filter(f=>f.parent===chosen)
    get('.toc-rail').classList.toggle('is-source',source)
    for(const b of el.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String((b.dataset.tab==='source')===source))
    get('[data-toc=copy-all]').hidden=!source||!sources.length
    get('[data-toc=mobile] span').textContent=item?.title||plainName(source)
    tree()
    const header=get('.toc-banner')
    const title=item?.title||plainName(source)
    const direct=visible(item?.entries||[])
    if(source||direct.length<2)reorder=false
    const parents=breadcrumbs(current(),chosen).slice(0,-1)
    const siblings=item?current().filter(f=>f.parent===item.parent):[]
    const pos=siblings.indexOf(item)
    const hint=item?(source?'Układ z importu. Możesz skopiować tę gałąź do własnych kategorii.':''):
      (source?'Karty bez źródłowego folderu, w tym wpisy utworzone w Kronikach.':'Karty, których jeszcze nie ma w żadnej z Twoich kategorii.')
    header.innerHTML=`<div class="toc-path">${icon(source?'archive':'book-open')} ${source?'Foldery z importu':'Moje kategorie'}
      ${parents.map(f=>`${icon('chevron-right')}<button data-folder="${esc(f.id)}">${esc(f.title)}</button>`).join('')}</div>
      <div class="toc-heading"><h2>${esc(title)}</h2>
        ${item&&!source?`<div>${tool('edit','pencil','Edytuj kategorię')}${tool('settings','ellipsis','Opcje kategorii')}</div>`:''}</div>
      ${(item?.description||hint)?`<p>${esc(item?.description||hint)}</p>`:''}
      ${children.length?`<div class="toc-children">${children.map(f=>`<button data-folder="${esc(f.id)}">${icon(f.icon)} ${esc(f.title)} ${icon('chevron-right')}</button>`).join('')}</div>`:''}
      <div class="toc-actions">
        ${item?(source?button('copy','copy-plus','Kopiuj gałąź'):
          button('add','plus','Dodaj karty','primary')+button('child','folder-plus','Podkategoria')):''}
        ${ctx.scope!=='world'?button('plan','panels-top-left','Na ekran MG'):''}
        ${item&&!source&&direct.length>1?button('order',reorder?'check':'list-ordered',reorder?'Gotowe':'Kolejność'):''}
      </div>`
    get('.toc-switch').hidden=!children.length||reorder
    get('.toc-filters').hidden=reorder
    get('.toc-notice').innerHTML=reorder?'Przeciągnij karty lub użyj strzałek. Zmiany zapisują się na bieżąco.':''
    if(item&&!source)get('[data-toc=settings]').onclick=()=>options(item,siblings,pos)
    draw(header)
    results()
  }
  function results(){
    const list=get('.toc-results')
    const kind=get('[data-toc-kind]').value,query=get('[data-toc-query]').value
    const nested=!reorder&&!get('.toc-switch').hidden&&get('[data-toc-all]').checked
    const ids=members(chosen,nested),cards=visible(ids).map(id=>ctx.index.byId.get(id))
    shown=reorder?cards:lookup(cards.filter(e=>!kind||e.kind===kind),query,ctx.bodies)
    const hidden=ids.length-cards.length
    get('.toc-count').textContent='Karty · '+shown.length+(hidden?' · Niedostępne · '+hidden:'')
    const plan=get('[data-toc=plan]')
    if(plan){
      const count=shown.filter(isMaterial).length
      plan.hidden=!count||reorder
      plan.lastChild.textContent='Na ekran MG · '+count
      plan.title='Dodaj wszystkie pasujące materiały z tej listy'
    }
    const edit=!!folder()&&!source&&!nested
    list.innerHTML=shown.slice(0,limit).map((e,i)=>{
      const kind=categories[e.kind]
      const type=kind?.[2]||e.kind
      return `<div class="toc-row" data-row="${esc(e.id)}" draggable="${reorder}">
        ${reorder?icon('grip-vertical'):''}
        <button class="toc-card" data-card="${esc(e.id)}"><i data-kind="${esc(e.kind)}">${icon(kind?.[1]||'file-text')}</i>
          <span><strong>${esc(e.title)}</strong><small>${esc([type,e.status,e.date].filter(Boolean).join(' · '))}</small></span></button>
        <div>${reorder?tool('up','arrow-up','Wyżej · '+e.title,i===0)+tool('down','arrow-down','Niżej · '+e.title,i===shown.length-1):
          tool('preview','eye','Podgląd · '+e.title)+(edit?tool('detach','minus','Odłącz · '+e.title):tool('assign','folder-plus','Kategorie · '+e.title))}</div>
      </div>`
    }).join('')||`<p class="toc-empty">${!reorder&&(kind||query)?'Brak wyników. Zmień filtr lub wyszukiwane słowa.':edit?'Dodaj karty z biblioteki lub utwórz podkategorię.':'Brak kart w tym widoku.'}</p>`
    if(shown.length>limit)list.insertAdjacentHTML('beforeend',button('more','chevron-down','Pokaż więcej · '+limit+' z '+shown.length))
    draw(list)
  }
  async function save(folders,id=chosen,reset=id!==chosen){
    if(!active()||saving)throw Error('Zaczekaj na zapis lub otwórz spis ponownie.')
    saving=el.inert=true
    ++serial
    try{
      const next=await ctx.api('/api/collections',{scope:ctx.scope,rev:state.rev,folders})
      if(!active())return
      state=next
      if(reset)get('[data-toc-search]').value=''
      choose(id,reset)
      ctx.toast('Zapisano spis treści.')
    }catch(error){
      if(error.status===409&&active()){
        get('.toc-conflict').hidden=false
        throw Error('Spis zmienił się na innym urządzeniu. Zamknij okno i wczytaj aktualny spis.')
      }
      throw error
    }finally{saving=el.inert=false}
  }
  function form(item,parent=''){
    const {folders,rev}=state
    folderDialog({folders,folder:item,parent,save:next=>{
      if(state.rev!==rev)throw Error('Spis zmienił się. Otwórz formularz ponownie.')
      if(!item)return save([...folders,next],next.id)
      const changed=folders.map(f=>f.id===item.id?{...next,parent:item.parent}:f)
      return save(next.parent===item.parent?changed:moveFolder(changed,item.id,next.parent))
    }})
  }
  function options(item,siblings,pos){
    const box=dialog('Opcje kategorii',`<div class="stack">
      <strong>${esc(item.title)}</strong>
      ${button('edit','folder-input','Zmień nazwę, opis lub położenie')}
      <div class="row">${button('higher','arrow-up','Wyżej')}${button('lower','arrow-down','Niżej')}</div>
      ${button('delete','trash-2','Usuń kategorię','danger')}</div>`)
    box.querySelector('[data-toc=higher]').disabled=!pos
    box.querySelector('[data-toc=lower]').disabled=pos===siblings.length-1
    box.onclick=e=>{
      const action=e.target.closest('[data-toc]')?.dataset.toc
      if(!action)return
      box.close()
      if(action==='edit')return form(item)
      if(action==='delete')return confirmAction('Usunąć kategorię „'+item.title+'”?','Karty pozostaną w bibliotece. Podkategorie przejdą o poziom wyżej.','Usuń kategorię',()=>{
        const next=removeFolder(current(),chosen)
        return save(next,item.parent||next[0]?.id||plainKey(false),true)
      })
      const before=siblings[pos+(action==='higher'?-1:2)]?.id||''
      save(moveFolder(current(),chosen,item.parent,before)).catch(notify)
    }
  }
  function copy(all){
    const branch=copyBranch(sources,all?'':chosen)
    const count=new Set(branch.flatMap(f=>f.entries)).size
    confirmAction('Skopiować układ do moich kategorii?',
      `Nowe kategorie · ${branch.length}. Powiązane karty · ${count}. Zachowasz oryginalne foldery i po jednej wersji każdej karty.`,
      'Kopiuj',()=>save([...state.folders,...branch],branch[0].id))
  }
  function navigate(id){
    get('.toc-rail').classList.remove('toc-expanded')
    get('[data-toc=mobile]').setAttribute('aria-expanded','false')
    get('[data-toc-search]').value=''
    choose(id)
    if(get('.toc-banner').getBoundingClientRect().top<0)get('.toc-layout').scrollIntoView?.({block:'start'})
  }
  function shift(id,dir){
    const ids=visible(folder().entries),pos=ids.indexOf(id)
    if(pos<0||!ids[pos+dir])return
    return save(moveCard(current(),chosen,id,ids[pos+(dir===1?2:-1)]||''))
  }
  function assign(entry){
    return assignCollections(ctx,entry,next=>{
      if(!active())return
      serial++
      state=next
      choose(chosen,false)
    })
  }
  async function click(e){
    const b=e.target.closest('button')
    if(!b||saving)return
    const d=b.dataset
    if(d.toc==='reload')return check(true)
    if(!state)return
    if(d.folder)return navigate(d.folder)
    if(d.toggle){
      if(expanded.has(d.toggle))expanded.delete(d.toggle)
      else expanded.add(d.toggle)
      return tree()
    }
    if(d.tab){
      if(source===(d.tab==='source'))return
      source=d.tab==='source'
      get('[data-toc-search]').value=''
      return choose(current()[0]?.id||plainKey(source))
    }
    const item=folder(),id=b.closest('[data-row]')?.dataset.row
    switch(d.toc){
      case 'mobile':{
        const open=get('.toc-rail').classList.toggle('toc-expanded')
        b.setAttribute('aria-expanded',String(open))
        break
      }
      case 'new':return form()
      case 'child':return form(null,chosen)
      case 'edit':return form(item)
      case 'copy':case 'copy-all':return copy(d.toc==='copy-all')
      case 'add':return pickCards(ctx,item,ids=>save(addCards(current(),chosen,ids),chosen,true))
      case 'plan':{
        const cards=shown.filter(isMaterial)
        if(cards.length>materialLimit)return ctx.toast('Na ekranie MG mieści się do '+materialLimit+' kart. Zawęź listę wyszukiwarką lub filtrem.')
        return attachCards(ctx,cards)
      }
      case 'more':limit+=50;return results()
      case 'preview':return previewCard(id,ctx)
      case 'assign':return assign(ctx.index.byId.get(id))
      case 'detach':return confirmAction('Odłączyć kartę?',
        '„'+ctx.index.byId.get(id).title+'” zniknie tylko z kategorii „'+item.title+'”.','Odłącz',()=>save(removeCard(current(),chosen,id)))
      case 'order':reorder=!reorder;return paint()
      case 'up':case 'down':return shift(id,d.toc==='up'?-1:1)
    }
  }
  function mount(){
    el.innerHTML=`<section class="toc">
      <div class="view-head"><h1>Spis treści</h1>${button('new','folder-plus','Nowa kategoria','primary')}</div>
      <div class="toc-conflict" role="alert" hidden>Spis zmienił się na innym urządzeniu. ${button('reload','refresh-cw','Wczytaj aktualny spis')}</div>
      <div class="toc-layout">
        <button data-toc="mobile" aria-expanded="false">${icon('list-tree')}<span></span>${icon('chevrons-up-down')}</button>
        <aside class="panel toc-rail">
          <div class="toc-tabs"><button data-tab="mine">Moje kategorie</button><button data-tab="source">Z importu</button></div>
          <input type="search" aria-label="Szukaj kategorii" placeholder="Szukaj kategorii…" data-toc-search>
          <div class="toc-tree"></div>
          ${button('copy-all','folders','Kopiuj cały układ')}
        </aside>
        <section class="panel toc-pane">
          <header class="toc-banner"></header>
          <div class="toc-filters">
            <input type="search" data-toc-query placeholder="Szukaj w kartach…" aria-label="Szukaj w kartach">
            <select data-toc-kind aria-label="Rodzaj karty"><option value="">Wszystkie rodzaje</option>
              ${Object.entries(categories).map(([k,[name]])=>`<option value="${esc(k)}">${esc(name)}</option>`).join('')}</select>
          </div>
          <div class="toc-summary"><small class="toc-count"></small>
            <label class="toc-switch"><input type="checkbox" data-toc-all> Z podkategoriami</label>
          </div>
          <small class="toc-notice"></small>
          <div class="toc-results"></div>
        </section>
      </div>
    </section>`
    draw(el)
    get('[data-toc-search]').oninput=tree
    get('[data-toc-query]').oninput=get('[data-toc-kind]').onchange=get('[data-toc-all]').onchange=()=>{
      limit=50;results()
    }
    const rows=get('.toc-results')
    rows.ondragstart=e=>{
      if(!reorder||saving)return e.preventDefault()
      drag=e.target.closest('[data-row]')?.dataset.row
      if(drag)e.dataTransfer.setData('text/plain',drag)
    }
    const clearDrop=()=>get('.toc-over')?.classList.remove('toc-over','toc-after')
    rows.ondragover=e=>{
      const target=e.target.closest('[data-row]')
      clearDrop()
      if(!target||!drag||drag===target.dataset.row)return
      e.preventDefault()
      target.classList.add('toc-over')
      const rect=target.getBoundingClientRect()
      if(e.clientY>rect.top+rect.height/2)target.classList.add('toc-after')
    }
    rows.ondrop=e=>{
      e.preventDefault()
      const target=e.target.closest('.toc-over')
      if(!reorder||!drag||!target)return
      const key=target.dataset.row
      const before=target.classList.contains('toc-after')?shown[shown.findIndex(c=>c.id===key)+1]?.id||'':key
      clearDrop()
      save(moveCard(current(),chosen,drag,before)).catch(notify)
      drag=null
    }
    rows.ondragend=()=>{clearDrop();drag=null}
  }
  async function check(force=false){
    const token=++serial
    const next=await ctx.api(url)
    if(!active()||token!==serial||saving)return
    if((drag||document.querySelector('dialog[open]'))&&state)return
    if(!force&&state?.rev===next.rev)return
    const first=!state
    state=next
    if(first)mount()
    get('.toc-conflict').hidden=true
    const key=first?initial:chosen
    const fallback=next.folders[0]?.id||sources.find(f=>/^\d/.test(f.title))?.id||sources[0]?.id||plainKey(false)
    choose(key||fallback,first||force)
  }
  el.onclick=e=>click(e).catch(notify)
  el.innerHTML='<p class="muted" role="status">Otwieram spis treści…</p>'
  check().catch(err=>{
    if(!active())return
    el.innerHTML=`<p class="error">${esc(err.message)}</p>${button('reload','refresh-cw','Spróbuj ponownie')}`
    draw(el)
  })
  return {
    stop(){dead=true;serial++},
    busy:()=>saving||!!drag,dirty:()=>saving,
    async flush(){if(saving)throw Error('Poczekaj na zapis kategorii.')},
    check,
    refresh(next){
      ctx=next
      sources=sourceFolders(ctx.entries)
      if(state)choose(chosen,false)
    }
  }
}
