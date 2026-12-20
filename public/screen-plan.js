import {dialog,esc,icon,toast} from './common.js'
import {confirmed,isOpen,timelineGroup} from './dates.js'

export const materialLimit=300
export const isMaterial=e=>!!e&&!e.deleted&&e.kind!=='szablon'&&
  (e.kind!=='wydarzenie'||confirmed(e)||isOpen(e))

// Plan założony w edytorze nie ma jeszcze szkicu. Obie drogi na ekran MG
// powinny wczytać te same materiały, wraz z prywatnymi powiązaniami.
export function initialDraft(session,index){
  const goal=session?.body?.match(/^## Cel sesji\r?\n([\s\S]*?)(?=\r?\n## |(?![\s\S]))/m)?.[1]?.trim()
  const items=session?[...(index.links.get(session.id)||[])].slice(0,materialLimit):[]
  return {title:session?.title||'',goal:goal==='…'?'':goal||'',date:session?.date||'',
    ...(session?{dateOrigin:session.date||''}:{}),report:'',gm:'',items,done:[],initiative:null}
}

export function attachCards(ctx,entries){
  const ids=new Set(entries.map(e=>e.id))
  if(!ids.size||entries.some(e=>!isMaterial(e)))return toast('Wybierz dostępne karty lub otwarte sceny.')
  const sessions=ctx.entries.filter(e=>e.kind==='sesja').sort((a,b)=>(a.order||0)-(b.order||0))
  const plans=sessions.filter(e=>timelineGroup(e)==='plany'&&!ids.has(e.id))
  const order=(sessions.at(-1)?.order||0)+1
  const d=dialog('Dodaj na ekran MG',`<form class="stack sc-attach">
    <label>Wybierz plan lub szkic<select name="key">
      ${plans.map(e=>`<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')}
      <option value="next">Szkic następnej sesji · ${order}</option>
    </select></label>
    <details ${entries.length<6?'open':''}><summary>Wybrane karty · ${ids.size}</summary>
      <ul>${entries.map(e=>`<li>${esc(e.title)}</li>`).join('')}</ul></details>
    <p class="muted">Nowe karty trafią na koniec listy. Statusy wydarzeń pozostaną bez zmian.</p>
    <p role="alert" class="error"></p>
    <div class="sc-actions"><button type="submit">Dodaj</button>
    <button class="primary" type="submit" data-add-open>Dodaj i otwórz ${icon('arrow-right')}</button></div>
  </form>`)
  const form=d.querySelector('form'),close=d.querySelector('[data-close]')
  d.oncancel=ev=>{if(form.inert)ev.preventDefault()}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(form.inert)return
    const scope=ctx.scope,key=form.elements.key.value
    const open=ev.submitter?.hasAttribute('data-add-open')
    const error=form.querySelector('[role=alert]')
    error.textContent=''
    form.inert=close.disabled=true
    try{
      const {rev,state}=await ctx.api('/api/screen?'+new URLSearchParams({scope,key}))
      const next=state||initialDraft(ctx.index.byId.get(key),ctx.index)
      const add=[...ids].filter(id=>!next.items.includes(id))
      if(next.items.length+add.length>materialLimit)throw Error('Zmniejsz wybór. Wolne miejsca na ekranie MG · '+(materialLimit-next.items.length)+'.')
      if(add.length){
        await ctx.api('/api/screen',{scope,key,rev,state:{...next,items:[...next.items,...add]}})
      }
      d.close()
      if(open&&ctx.active())ctx.go('screen',key)
      toast(add.length?'Dodano na ekran MG · '+add.length:'Wszystkie wybrane karty są już na ekranie MG.')
    }catch(err){
      error.textContent=err.status===409?'Plan zmienił się na innym urządzeniu. Spróbuj ponownie lub odśwież listę planów.':err.message
    }finally{form.inert=close.disabled=false}
  }
}
