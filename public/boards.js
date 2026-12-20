import {confirmAction,esc,icon,icons} from './common.js'
import {boardTitle} from './board-dialogs.js'
import {boardCanvas} from './board-canvas.js'
import {screenWriter} from './screen-save.js'

const when=new Intl.DateTimeFormat('pl',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
function boardList(el,ctx,rows,create,archive){
  const card=b=>`<article class="panel wb-preview">
    <button class="wb-open" data-open-board="${esc(b.id)}" ${b.archived?'disabled':''}>
      <span class="wb-symbol">${icon('waypoints')}</span>
      <span><strong>${esc(b.title)}</strong><small>${icon('layers')} ${b.nodes} el. ${icon('move-up-right')} ${b.edges} poł.</small></span>
    </button>
    <footer><small>${when.format(new Date(b.updated))}</small>
      <button class="bare" data-archive-board="${esc(b.id)}">${icon(b.archived?'archive-restore':'archive')}${b.archived?'Przywróć':'Archiwizuj'}</button>
    </footer></article>`
  const active=rows.filter(b=>!b.archived),archived=rows.filter(b=>b.archived)
  el.innerHTML=`<div class="wb-banner row"><div>
    <div class="eyebrow">${icon('lock-keyhole')} Tylko dla MG</div><h1>Tablice fabuły</h1>
    <p class="muted">Połącz tropy, rozrysuj spisek lub porównaj możliwe przebiegi wydarzeń.</p></div>
    <button class="primary" data-new-board>${icon('plus')} Nowa tablica</button></div>
    <div class="wb-gallery">${active.map(card).join('')||`<button class="wb-first" data-new-board>
    ${icon('waypoints')} <strong>Utwórz pierwszą tablicę</strong> <span>Rozmieść karty, obrazy i prywatne notatki.</span></button>`}</div>
    ${archived.length?`<details class="wb-archive"><summary>Archiwum · ${archived.length}</summary><div class="wb-gallery">${archived.map(card).join('')}</div></details>`:''}`
  icons()
  el.querySelectorAll('[data-new-board]').forEach(btn=>btn.onclick=()=>boardTitle('','Nowa tablica',title=>create({title,nodes:[],edges:[]})))
  for(const btn of el.querySelectorAll('[data-open-board]'))btn.onclick=()=>ctx.go('boards',btn.dataset.openBoard)
  for(const btn of el.querySelectorAll('[data-archive-board]'))btn.onclick=async()=>{
    const row=rows.find(b=>b.id===btn.dataset.archiveBoard)
    if(!row.archived)return confirmAction('Zarchiwizować tablicę?',row.title+' · Możesz ją później przywrócić. Karty w bibliotece pozostaną bez zmian.','Archiwizuj',()=>archive(row))
    try{await archive(row)}catch(e){ctx.toast(e.message)}
  }
}

export function showBoards(el,ctx,id){
  const scope=ctx.scope,url='/api/boards?scope='+encodeURIComponent(scope)
  let writer,canvas,stopped=false,pending=false,stamp
  const active=()=>!stopped&&ctx.active()
  const dirty=()=>!!writer?.dirty()
  const busy=()=>pending||dirty()||!!canvas?.busy()||!!document.querySelector('dialog[open]')
  const flush=()=>writer?.flush()??Promise.resolve()
  const warn=e=>{if(dirty()){e.preventDefault();e.returnValue=''}}
  window.addEventListener('beforeunload',warn)
  function stop(){
    stopped=true
    writer?.stop()
    canvas?.stop()
    window.removeEventListener('beforeunload',warn)
  }
  async function create(state){
    const saved=await ctx.api('/api/boards',{scope,op:'save',rev:0,state})
    if(!active())return
    writer?.stop()
    writer=null
    ctx.go('boards',saved.id)
  }
  async function archive(row){
    const {id,rev,archived}=row
    await ctx.api('/api/boards',{scope,id,rev,op:archived?'restore':'archive'})
    if(active())ctx.go('boards',archived?id:'',true)
  }
  function showList(rows){
    const next=JSON.stringify(rows)
    if(stamp===next)return
    const open=el.querySelector('.wb-archive')?.open
    stamp=next
    boardList(el,ctx,rows,create,archive)
    const details=el.querySelector('.wb-archive')
    if(open&&details)details.open=true
  }
  async function readBoard(){
    const before=writer?.revision()
    const result=await ctx.api(url+'&id='+encodeURIComponent(id))
    if(!active()||writer&&(busy()||writer.revision()!==before))return
    if(result.archived){
      ctx.go('boards','',true)
      ctx.toast('Tablica jest w archiwum. Możesz ją przywrócić.')
      return
    }
    const view=canvas?.view()
    writer?.stop()
    canvas?.stop()
    writer=screenWriter({
      initialRev:result.rev,read:()=>canvas.state(),
      send:({rev,state})=>ctx.api('/api/boards',{scope,id,rev,op:'save',state}),
      status:(mode,error)=>canvas.status(mode,error)
    })
    canvas=boardCanvas(el,ctx,result.state,{view,changed:writer.changed,flush,create})
  }
  async function check(){
    if(!active()||busy())return
    const rows=await ctx.api(url)
    if(!active()||busy())return
    if(!id)return showList(rows)
    if(rows.find(b=>b.id===id)?.rev!==writer?.revision())await readBoard()
  }
  async function init(){
    pending=true
    el.innerHTML='<p class="muted">Otwieram tablice…</p>'
    try{
      if(id)await readBoard()
      else {
        const rows=await ctx.api(url)
        if(active())showList(rows)
      }
    }catch(error){
      if(active())el.innerHTML=`<p class="error">${esc(error.message)}</p><button data-view="boards">Moje tablice</button>`
    }finally{pending=false}
  }
  init()
  function refresh(next){
    if(!active()||busy()||next.scope!==scope)return
    Object.assign(ctx,next)
    canvas?.refresh()
  }
  return {dirty,busy,stop,check,flush,refresh}
}
