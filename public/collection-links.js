import {dialog,esc,icon,confirmAction} from './common.js'
import {sourceFolders,breadcrumbs} from './collection-model.js'
import {folderDialog} from './collection-form.js'
import {fold} from './links.js'

export function assignCollections(ctx,entry,onSaved){
  const {scope}=ctx
  const sources=sourceFolders(ctx.entries)
  const source=sources.find(f=>f.entries.includes(entry.id))
  const d=dialog('Kategorie karty',`
    <p class="cl-title">${esc(entry.title)}</p>
    ${source?`<button type="button" class="cl-source" data-visit="${esc(source.id)}">
      ${icon('archive')}<span><small>Folder z importu</small>${esc(breadcrumbs(sources,source.id).map(f=>f.title).join(' › '))}</span>${icon('arrow-up-right')}</button>`:''}
    <form class="stack">
      <div class="cl-head"><strong>Moje kategorie</strong><small role="status">Wczytuję…</small></div>
      <input type="search" aria-label="Szukaj kategorii" placeholder="Szukaj kategorii…" hidden>
      <div class="cl-list"></div>
      <p class="muted" data-empty hidden>Brak pasujących kategorii.</p>
      <p class="error" role="alert"></p>
      <button type="button" data-reload hidden>${icon('refresh-cw')} Wczytaj aktualny spis</button>
      <div class="row end"><button type="button" data-cancel>Anuluj</button>
        <button type="submit" class="primary" disabled>Zapisz</button></div>
    </form>`)
  d.classList.add('collection-links')
  const get=selector=>d.querySelector(selector)
  const list=get('.cl-list'),search=get('input[type=search]'),error=get('[role=alert]')
  const submit=get('[type=submit]'),reload=get('[data-reload]'),status=get('[role=status]')
  const draft=new Map()
  let state,busy=false
  const lock=flag=>{
    busy=flag
    get('form').inert=get('[data-close]').disabled=flag
    if(source)get('.cl-source').disabled=flag
  }
  const active=()=>d.open&&ctx.active?.()!==false
  function filter(){
    const word=fold(search.value.trim())
    let matches=0
    for(const row of list.children){
      row.hidden=!!word&&!row.dataset.search?.includes(word)
      if(!row.hidden)matches++
    }
    get('[data-empty]').hidden=!!matches
  }
  function count(){
    status.textContent='Wybrano · '+list.querySelectorAll('input:checked').length
    submit.disabled=!draft.size||!reload.hidden
  }
  function render(){
    const tree=new Map()
    for(const f of state.folders){
      if(!tree.has(f.parent))tree.set(f.parent,[])
      tree.get(f.parent).push(f)
    }
    const branch=(id,path=[])=> (tree.get(id)||[]).map(f=>{
      const trail=[...path,f.title],full=trail.join(' › ')
      const checked=draft.get(f.id)??f.entries.includes(entry.id)
      return `<div class="cl-item" style="--level:${Math.min(path.length,6)}" data-search="${esc(fold(full))}">
        <label title="${esc(full)}"><input type="checkbox" value="${esc(f.id)}" ${checked?'checked':''}>
          ${icon(f.icon)}<span>${esc(f.title)}</span></label>
        <button class="bare" type="button" data-visit="${esc(f.id)}" aria-label="Otwórz kategorię ${esc(full)}" title="Otwórz kategorię">${icon('arrow-up-right')}</button>
      </div>${branch(f.id,trail)}`
    }).join('')
    list.innerHTML=branch('')||`<div class="cl-first"><p>Utwórz pierwszą kategorię z tą kartą.</p>
      <button type="button" data-create>${icon('folder-plus')} Nowa kategoria</button></div>`
    search.hidden=state.folders.length<8
    if(search.hidden)search.value=''
    submit.hidden=!state.folders.length
    window.lucide.createIcons({root:list})
    filter()
    count()
  }
  async function load(){
    if(busy)return
    lock(true)
    try{
      const next=await ctx.api('/api/collections?scope='+encodeURIComponent(scope))
      if(!active())return
      const refresh=!!state
      state=next
      // Po konflikcie nałóż tylko lokalnie zmienione zaznaczenia na nowy spis.
      for(const [id,value] of draft){
        const folder=next.folders.find(f=>f.id===id)
        if(!folder||folder.entries.includes(entry.id)===value)draft.delete(id)
      }
      error.textContent=''
      reload.hidden=true
      render()
      if(refresh)ctx.toast?.('Wczytano aktualny spis. Sprawdź zaznaczenia.')
    }catch(err){
      status.textContent=''
      error.textContent=err.message
      reload.hidden=false
    }finally{lock(false)}
  }
  async function save(folders){
    if(!active()||busy)return
    lock(true)
    try{
      const result=await ctx.api('/api/collections',{scope,rev:state.rev,folders})
      if(!active())return
      d.close()
      onSaved?.(result)
      ctx.toast?.('Zapisano kategorie karty.')
    }catch(err){
      error.textContent=err.message
      if(err.status===409){
        reload.hidden=false
        submit.disabled=true
        const create=get('[data-create]')
        if(create)create.disabled=true
      }
      throw err
    }finally{lock(false)}
  }
  d.oncancel=e=>{if(busy)e.preventDefault()}
  get('[data-cancel]').onclick=()=>d.close()
  reload.onclick=load
  search.oninput=filter
  list.onchange=e=>{
    const input=e.target
    const f=state.folders.find(f=>f.id===input.value)
    if(input.checked===f.entries.includes(entry.id))draft.delete(f.id)
    else draft.set(f.id,input.checked)
    count()
  }
  d.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||busy)return
    if(b.hasAttribute('data-create')){
      folderDialog({folders:[],entries:[entry.id],save:async f=>{
        try{await save([f])}
        catch(err){
          if(err.status===409)throw Error('Spis zmienił się na innym urządzeniu. Anuluj formularz i wczytaj aktualny spis.')
          throw err
        }
      }})
    }
    if(b.dataset.visit){
      const go=()=>{d.close();ctx.go('collections',b.dataset.visit)}
      if(draft.size)confirmAction('Otworzyć kategorię?','Niezapisane zaznaczenia zostaną odrzucone.','Otwórz',go)
      else go()
    }
  }
  get('form').onsubmit=async e=>{
    e.preventDefault()
    if(busy||submit.disabled)return
    const folders=state.folders.map(f=>draft.has(f.id)?{...f,entries:draft.get(f.id)?
      [...f.entries,entry.id]:f.entries.filter(id=>id!==entry.id)}:f)
    try{await save(folders)}catch{if(!reload.hidden)reload.focus()}
  }
  load()
  return d
}
