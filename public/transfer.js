import {dialog,esc,icon,byTitle,clean} from './common.js'
import {confirmed} from './dates.js'

export function transferEvents(ctx,chosen){
  if(!chosen.length)return
  const intoHistory=!confirmed(chosen[0])
  const events=ctx.entries.filter(e=>e.kind==='wydarzenie'&&confirmed(e)===intoHistory&&e.order)
    .sort((a,b)=>a.order-b.order||byTitle(a,b))
  const sessions=ctx.entries.filter(e=>e.kind==='sesja'&&confirmed(e)).sort((a,b)=>b.order-a.order)
  const options=items=>items.map(e=>`<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('')
  const d=dialog(intoHistory?'Przenieś do historii':'Przywróć do propozycji',`<form class="stack tl-transfer">
    <strong>Wybrane wydarzenia · ${chosen.length}</strong>
    <ul>${chosen.map(e=>`<li>${esc(e.title)} <small>${esc(clean(e.date))}</small></li>`).join('')}</ul>
    <p class="muted">${intoHistory?'Potwierdzasz przebieg całych wybranych wydarzeń. Jeżeli zrealizowano tylko część sceny, wybierz „Zapisz osobny fakt” na jej karcie.':'Wpisy wrócą na oś proponowanych wydarzeń. Wcześniejsza data planu zostanie przywrócona, jeśli ją zapisano.'} Treść i wiedza graczy pozostaną bez zmian.</p>
    ${intoHistory?`<label>Data ${chosen.length>1?'dla całej grupy':''}<input name="date" maxlength="512" placeholder="Zostaw puste, aby zachować daty kart"></label>
      ${sessions.length?`<label>Powiąż z rozegraną sesją<select name="sessionId"><option value="">Bez dodatkowego powiązania</option>${options(sessions)}</select></label>`:''}`:''}
    <label>Miejsce na osi<select name="mode">
      <option value="date">${intoHistory?'Według daty, bez daty na końcu':'Przywróć kolejność lub dopasuj do rozdziału'}</option>
      <option value="append">Na końcu</option>
      ${events.length?'<option value="before">Przed wydarzeniem</option><option value="after">Po wydarzeniu</option>':''}
    </select></label>
    <label hidden>Wydarzenie odniesienia<select name="target" disabled>${options(events)}</select></label>
    <p class="error" role="alert"></p>
    <div class="row end"><button type="button" data-cancel>Anuluj</button>
    <button class="primary" type="submit">${icon('arrow-right-left')}${intoHistory?'Potwierdź i przenieś':'Przywróć do propozycji'}</button></div>
  </form>`)
  const form=d.querySelector('form'),{mode,target}=form.elements
  mode.onchange=()=>{target.closest('label').hidden=target.disabled=!['before','after'].includes(mode.value)}
  form.querySelector('[data-cancel]').onclick=()=>d.close()
  d.oncancel=e=>{if(form.inert)e.preventDefault()}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(form.inert)return
    const values=Object.fromEntries(new FormData(form))
    form.inert=d.querySelector('[data-close]').disabled=true
    try{
      await ctx.transfer({...values,to:intoHistory?'historia':'wydarzenie',ids:chosen.map(e=>e.id)})
      d.close()
    }catch(error){form.querySelector('[role=alert]').textContent=error.message}
    finally{form.inert=d.querySelector('[data-close]').disabled=false}
  }
}
