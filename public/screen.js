import {categories,clean,dialog,esc,icon,toast} from './common.js'
import {confirmed,isOpen,timelineGroup,chapterOf,chapterName} from './dates.js'
import {mountDice} from './dice.js'
import {mountInitiative} from './initiative.js'
import {screenWriter} from './screen-save.js'
import {pickMaterials} from './screen-pick.js'
import {previewCard} from './screen-card.js'

const proposal=e=>e?.kind==='wydarzenie'&&isOpen(e)&&!confirmed(e)
const facts=e=>e.kind==='wydarzenie'&&confirmed(e)
const lastFirst=(a,b)=>(b.order||0)-(a.order||0)
function cardType(e){
  if(e.kind==='wydarzenie')return confirmed(e)?'Historia świata':proposal(e)?'Propozycja':'Odłożone'
  return categories[e.kind][2]
}

function compareDrafts(local,remote,index){
  const card=id=>index.byId.get(id)?.title||'Niedostępna karta'
  const materials=s=>s.items.map(id=>(s.done.includes(id)?'☑ ':'☐ ')+card(id)).join('\n')
  const combat=s=>{
    const fight=s.initiative
    if(!fight?.actors.length)return ''
    return ['Runda '+fight.round,...fight.actors.map(a=>[
      (a.id===fight.current?'→ ':'')+a.name,'Inicjatywa '+a.initiative,a.hp+'/'+a.maxHp+' PŻ',a.cardId?card(a.cardId):''
    ].filter(Boolean).join(' · '))].join('\n')
  }
  const fields=[
    ['Tytuł',s=>s.title],['Data w świecie',s=>s.date],['Cel sesji',s=>s.goal],
    ['Co gracze widzieli',s=>s.report],['Za kulisami · tylko MG',s=>s.gm],
    ['Materiały',materials],['Walka',combat]
  ]
  const differences=fields.map(([name,value])=>{
    const here=value(local),there=remote?value(remote):''
    if(here===there)return ''
    return `<section><h3>${name}</h3><div>
      ${[here,there].map((text,i)=>`<label>${i?'Na serwerze':'Na tym urządzeniu'}
        <textarea readonly rows="${text.length>90||text.includes('\n')?5:2}" placeholder="Brak">${esc(text)}</textarea></label>`).join('')}
      </div></section>`
  }).join('')
  return differences||'<p>Widoczna treść obu wersji jest taka sama.</p>'
}

export function showScreen(el,ctx,requested){
  const sessions=ctx.entries.filter(e=>e.kind==='sesja').sort(lastFirst)
  const open=sessions.filter(e=>timelineGroup(e)==='plany')
  const session=requested?open.find(e=>e.id===requested):open.at(-1)
  const key=session?.id||'next'
  const order=session?.order||(sessions[0]?.order||0)+1
  const get=()=>ctx.api('/api/screen?'+new URLSearchParams({scope:ctx.scope,key}))
  const send=data=>ctx.api('/api/screen',{scope:ctx.scope,key,base:ctx.base,...data})
  let writer,stopped=false,sending=false,tab='notes',pane='plan',conflict=false
  const find=s=>el.querySelector(s)
  const dirty=()=>!!writer?.dirty()
  const busy=()=>sending||dirty()||!!el.querySelector('input:focus,textarea:focus,select:focus')||!!document.querySelector('dialog[open]')
  const flush=()=>writer?.flush()||Promise.resolve()
  const warn=event=>{if(dirty()||sending)event.preventDefault()}
  window.addEventListener('beforeunload',warn)
  function stop(){
    stopped=true
    writer?.stop()
    window.removeEventListener('beforeunload',warn)
  }
  async function check(){
    if(!writer||busy()||stopped)return
    const active=writer,rev=writer.revision()
    const result=await get()
    if(result.rev!==rev&&active===writer&&writer.revision()===rev&&!stopped&&!busy()){
      render(result)
      toast('Wczytano zmiany z drugiego urządzenia.')
    }
  }
  function showError(error){
    if(stopped)return
    el.innerHTML=`<h1>Ekran MG</h1><p class="error">${esc(error.message)}</p><button data-view="screen">Spróbuj ponownie</button>`
  }
  if(requested&&requested!=='next'&&!session){
    const e=sessions.find(e=>e.id===requested)
    el.innerHTML=`<div class="stack"><h1>Ekran MG</h1><p>Ten plan nie jest już otwarty.</p>
      ${e?`<button data-card="${esc(e.id)}">${esc(e.title)}</button>`:''}<button data-view="screen">Wróć do przygotowań</button></div>`
  }else{
    el.innerHTML='<div class="loader">Otwieram ekran MG…</div>'
    get().then(render).catch(showError)
  }
  return {dirty,busy,stop,check,flush}

  function render({rev,state}){
    if(stopped)return
    writer?.stop()
    conflict=false
    const previous=sessions.find(confirmed)
    const recent=ctx.entries.filter(facts).sort(lastFirst)
    const latest=recent[0]
    const links=session?[...new Set([...(session.related||[]),...ctx.index.links.get(key)])].filter(id=>ctx.index.byId.has(id)).slice(0,300):[]
    const goal=session?.body?.match(/^## Cel sesji\r?\n([\s\S]*?)(?=\r?\n## |(?![\s\S]))/m)?.[1]?.trim()
    const data=state||{title:session?.title||'',goal:goal==='…'?'':goal||'',date:session?.date||'',report:'',gm:'',items:links,done:[],initiative:null}
    let otherDate
    if(session){
      const current=session.date||''
      if(state&&data.dateOrigin!==current){
        if(data.date!==current&&data.date!==data.dateOrigin)otherDate=data.date
        data.date=current
      }
      data.dateOrigin=current
    }
    const title=session?.title||'Sesja '+order
    const selected=id=>data.items.includes(id)
    const allowed=id=>{
      const e=ctx.index.byId.get(id)
      return e&&id!==key&&e.kind!=='szablon'&&(e.kind!=='wydarzenie'||proposal(e)||confirmed(e))
    }
    const addCard=id=>{
      if(!allowed(id)||selected(id)||data.items.length>=300)return false
      data.items.push(id)
      updateList()
      writer.changed()
      return true
    }
    const controls={...ctx,sessionId:key,canAddCard:allowed,hasCard:selected,addCard}
    const openCard=id=>previewCard(id,controls)
    const suggestions=new Set()
    for(const id of ctx.index.links.get(latest?.id)||[]){
      const e=ctx.index.byId.get(id)
      if(e&&['lokacja','bn','bg','wątek','notatka'].includes(e.kind))suggestions.add(e)
    }
    for(const e of ctx.entries)if(e.pinned||e.kind==='bg'||e.kind==='konsekwencja'&&isOpen(e))suggestions.add(e)
    for(const e of recent.slice(1,4))suggestions.add(e)
    for(const e of ctx.entries)if(e.kind==='wątek'&&isOpen(e))suggestions.add(e)
    const tools=[['notes','notebook-pen','Notatki'],['battle','swords','Walka'],['dice','dices','Kości']]
    el.innerHTML=`<section class="sc">
      <div class="sc-head"><div><div class="eyebrow"><span class="diamond"></span>${session?'Plan sesji':'Szkic'} · Tylko MG</div>
        <h1>${esc(title)}</h1></div>
        <div class="sc-actions">
          ${open.length?`<select aria-label="Wybierz sesję" data-session>${open.map(e=>`<option value="${esc(e.id)}" ${e.id===key?'selected':''}>${esc(e.title)}</option>`).join('')}
            <option value="next" ${!session?'selected':''}>Nowy szkic · sesja ${(sessions[0]?.order||0)+1}</option></select>`:''}
          ${session?`<button data-open="${esc(key)}">${icon('book-open')} Karta sesji</button>`:`<button data-plan>${icon('book-plus')} Utwórz plan</button>`}
          <button data-finish class="primary">${icon('book-check')} Podsumuj</button>
        </div></div>
      <div class="sc-feedback"><span data-state role="status">${state?'Szkic zapisany':'Zmiany zapisują się automatycznie'}</span>
        <button data-retry hidden>Spróbuj ponownie</button><button data-compare hidden>Porównaj wersje</button></div>
      ${latest||previous?`<div class="sc-recent panel">
        <span class="sc-seal">${icon('history')}</span>
        <div><small>${latest?'Ostatnie wydarzenie':'Ostatnia sesja'}${(latest||previous).date?' · '+esc(clean((latest||previous).date)):''}</small>
          <button data-open="${esc((latest||previous).id)}">${esc((latest||previous).title)}${icon('arrow-up-right')}</button></div>
        ${latest&&previous?`<button data-open="${esc(previous.id)}">${icon('book-open')} ${esc(previous.title)}</button>`:''}
      </div>`:''}
      <div class="sc-tabs sc-mobile panel" role="group" aria-label="Narzędzia sesji">
        ${[['plan','list-checks','Plan'],...tools].map(([k,i,label])=>`<button data-pane-select="${k}">${icon(i)}${label}</button>`).join('')}
      </div>
      <div class="sc-layout"><div class="stack">
        <section class="panel sc-section">
          <div class="sc-plan-fields">
            ${session?'':`<label>Tytuł planu<input data-field="title" placeholder="${esc(title)}" maxlength="350"></label>`}
            <label>Data w świecie<input data-field="date" placeholder="Dzień lub przedział" maxlength="512"></label>
          </div>
          ${otherDate!==undefined?`<div class="sc-line" data-date-choice><small>Wczytano nową datę z karty sesji.</small>
            <button data-restore-date>Przywróć ze szkicu · ${esc(otherDate)||'bez daty'}</button></div>`:''}
          <label>${session?'Cel sesji · ekran MG':'Cel sesji'}<textarea rows="2" data-field="goal" maxlength="5000" placeholder="Co drużyna chce osiągnąć?"></textarea></label>
        </section>
        <section class="panel sc-section">
          <div class="sc-line"><h2>Na sesję</h2><small data-count></small>
            <button data-materials>${icon('plus')} Dodaj materiały</button></div>
          <div class="sc-progress" hidden><div></div></div>
          <div data-list></div>
          <div data-handy></div>
        </section>
      </div>
      <div class="sc-tools panel">
        <div class="sc-tabs">${tools.map(([k,i,label])=>`<button data-tool-tab="${k}">${icon(i)}${label}</button>`).join('')}</div>
        <div class="sc-section" data-tool-body="notes">
          <label>Co gracze widzieli<textarea data-field="report" maxlength="200000" rows="6" placeholder="Przebieg spotkania i decyzje drużyny. Użyj [[linków]] do kart."></textarea></label>
          <label>Za kulisami · tylko MG<textarea data-field="gm" maxlength="200000" rows="5" placeholder="Sekrety, skutki decyzji i pomysły na następną sesję…"></textarea></label>
          <small>Podsumowanie przenosi relację do kroniki. Gracze nie otrzymują żadnych materiałów.</small>
        </div>
        <div class="sc-section" data-tool-body="battle"></div>
        <div class="sc-section" data-tool-body="dice"><h3>Kości MG</h3><div data-dice></div></div>
      </div></div></section>`
    const root=find('.sc')
    const status=(mode,error)=>{
      if(stopped)return
      if(error?.status===409)conflict=true
      find('[data-state]').textContent=error?.message||({dirty:'Niezapisane zmiany',saving:'Zapisywanie…',saved:'Szkic zapisany'})[mode]
      find('[data-state]').classList.toggle('error',!!error)
      find('[data-retry]').hidden=!error||conflict
      find('[data-compare]').hidden=!conflict
    }
    const startWriter=initialRev=>screenWriter({initialRev,read:()=>structuredClone(data),send,status})
    writer=startWriter(rev)
    function showTab(name){
      pane=name
      if(name!=='plan')tab=name
      root.dataset.pane=pane
      for(const b of root.querySelectorAll('[data-pane-select]'))b.setAttribute('aria-pressed',String(b.dataset.paneSelect===pane))
      for(const b of root.querySelectorAll('[data-tool-tab]'))b.setAttribute('aria-pressed',String(b.dataset.toolTab===tab))
      for(const panel of root.querySelectorAll('[data-tool-body]'))panel.hidden=panel.dataset.toolBody!==tab
    }
    showTab(pane)
    mountDice(find('[data-dice]'))
    mountInitiative(find('[data-tool-body=battle]'),data.initiative,{...ctx,openCard},value=>{
      data.initiative=value
      writer.changed()
    })
    for(const input of root.querySelectorAll('[data-field]')){
      input.value=data[input.dataset.field]||''
      input.oninput=()=>{
        data[input.dataset.field]=input.value
        if(input.dataset.field==='date')find('[data-date-choice]')?.remove()
        writer.changed()
      }
    }
    if(otherDate!==undefined)find('[data-restore-date]').onclick=()=>{
      const date=find('[data-field=date]')
      date.value=otherDate
      date.oninput()
    }
    function updateList(){
      const container=find('[data-list]')
      const handy=find('[data-handy]')
      const count=data.items.length
      find('[data-count]').textContent=count?data.done.length+' / '+count:''
      find('.sc-progress').hidden=!count
      find('.sc-progress div').style.width=(count?100*data.done.length/count:0)+'%'
      container.innerHTML=data.items.map((id,i)=>{
        const e=ctx.index.byId.get(id)
        const label=e?.title||'Niedostępna karta'
        const details=e?[cardType(e),chapterOf(e)?chapterName(chapterOf(e)):'',clean(e.date)].filter(Boolean).join(' · '):'Usuń z listy albo przywróć z kosza'
        const action=(move,symbol,text,disabled=false)=>`<button class="bare" data-move="${move}" title="${text}" aria-label="${text} · ${esc(label)}" ${disabled?'disabled':''}>${icon(symbol)}</button>`
        return `<div class="sc-item" data-index="${i}">
          <input type="checkbox" aria-label="Odznacz na liście · ${esc(label)}" ${data.done.includes(id)?'checked':''}>
          <button data-open="${esc(id)}" ${e?'':'disabled'}><strong>${esc(label)}</strong><small>${esc(details)}</small></button>
          ${action('up','chevron-up','Przesuń wyżej',!i)}${action('down','chevron-down','Przesuń niżej',i===count-1)}${action('remove','x','Usuń z listy')}
        </div>`
      }).join('')+(count?'<small>Zaznaczenie na liście nie potwierdza wydarzenia.</small>':'<p class="muted">Wybierz sceny, postacie i tropy potrzebne przy stole.</p>')
      const offered=[...suggestions].filter(e=>allowed(e.id)&&!selected(e.id)).slice(0,5)
      handy.innerHTML=offered.length?`<h3>Pod ręką</h3>${offered.map(e=>`<div class="sc-suggestion">
        <button data-open="${esc(e.id)}">${icon(categories[e.kind][1])}<span>${esc(e.title)}</span></button>
        <button data-add="${esc(e.id)}" class="bare" title="Dodaj do listy" aria-label="Dodaj do listy · ${esc(e.title)}">${icon('plus')}</button>
      </div>`).join('')}`:''
      window.lucide.createIcons({root:container})
      window.lucide.createIcons({root:handy})
    }
    updateList()
    window.lucide.createIcons({root})
    const chooser=find('[data-session]')
    if(chooser)chooser.onchange=()=>{
      const dest=chooser.value
      chooser.value=key
      ctx.go('screen',dest)
    }
    find('[data-list]').onchange=event=>{
      const row=event.target.closest('[data-index]')
      const id=data.items[Number(row.dataset.index)]
      data.done=event.target.checked?[...data.done,id]:data.done.filter(k=>k!==id)
      updateList()
      find(`[data-index="${row.dataset.index}"] input`)?.focus({preventScroll:true})
      writer.changed()
    }
    const compare=async()=>{
      const remote=await get()
      if(stopped)return
      const d=dialog('Dwie wersje szkicu',`<p>${remote.state?'Porównaj zmienione pola. Wybór zastąpi cały szkic.':'Szkic przeniesiono do planu lub kroniki. Skopiuj lokalne zmiany przed powrotem do sesji.'}</p>
        <div class="sc-versions">${compareDrafts(data,remote.state,ctx.index)}</div>
        <div class="sc-actions"><button data-theirs>Odrzuć lokalne zmiany</button>
          ${remote.state?'<button data-mine>Zastąp wersję na serwerze</button>':''}</div>`)
      d.classList.add('sc-compare')
      d.querySelector('[data-theirs]').onclick=()=>{d.close();render(remote)}
      const mine=d.querySelector('[data-mine]')
      if(mine)mine.onclick=()=>{
        d.close()
        writer.stop()
        conflict=false
        writer=startWriter(remote.rev)
        writer.changed()
        flush().catch(()=>{})
      }
    }
    async function submit(op,extra={}){
      if(sending)return
      sending=root.inert=true
      try{
        await flush()
        const result=await send({op,state:data,rev:writer.revision(),...extra})
        writer.stop()
        writer=null
        if(stopped)return
        const message=op==='plan'?'Utworzono plan sesji.':'Zapisano sesję w kronice. Gracze nie otrzymali materiałów.'
        const reload=()=>ctx.screenSaved(op==='plan'?'screen':'entry',result.key)
        root.innerHTML=`<h1>Ekran MG</h1><p role="status">${message}</p><button data-reload>Otwórz zapis</button>`
        root.onclick=null
        find('[data-reload]').onclick=()=>reload().catch(err=>toast(err.message))
        try{await reload();toast(message)}
        catch{toast('Zapisano dane. Ponów wczytywanie po odzyskaniu połączenia.')}
      }finally{root.inert=sending=false}
    }
    root.onclick=async event=>{
      const button=event.target.closest('button')
      if(!button||button.disabled)return
      const {toolTab,paneSelect,open,move,add}=button.dataset
      try{
        if(paneSelect){
          showTab(paneSelect)
          if(find('.sc-layout').getBoundingClientRect().top<0)find('.sc-mobile').scrollIntoView?.({block:'start'})
          return
        }
        if(toolTab)return showTab(toolTab)
        if(open)return openCard(open)
        if(add){if(!addCard(add))toast('Nie udało się dodać tej karty.');return}
        if(move){
          const at=Number(button.closest('[data-index]').dataset.index)
          const [id]=data.items.splice(at,1)
          if(move==='remove')data.done=data.done.filter(k=>k!==id)
          else data.items.splice(at+(move==='up'?-1:1),0,id)
          updateList()
          writer.changed()
        }
        if(button.hasAttribute('data-materials'))pickMaterials(controls)
        if(button.hasAttribute('data-retry'))await flush()
        if(button.hasAttribute('data-compare'))await compare()
        if(button.hasAttribute('data-plan'))await submit('plan')
        if(button.hasAttribute('data-finish')){
          if(!data.report.trim()){
            showTab('notes')
            find('[data-field=report]').focus()
            return toast('Najpierw wpisz, co rzeczywiście wydarzyło się na sesji.')
          }
          finishDialog(data,ctx,submit)
        }
      }catch(error){toast(error.message)}
    }
  }
}

function finishDialog(data,ctx,submit){
  const scenes=data.items.map(id=>ctx.index.byId.get(id)).filter(proposal)
  const d=dialog('Podsumuj sesję',`<form class="stack sc-finish">
    <p>Relacja trafi do kroniki, a zapiski zza kulis do pola MG. Gracze nie otrzymają żadnych materiałów.</p>
    <details><summary>Sprawdź relację</summary><p>${esc(data.report)}</p></details>
    ${scenes.length?`<strong>Które sceny wydarzyły się w całości?</strong>
      <div class="sc-confirm">${scenes.map(e=>`<label><input type="checkbox" name="event" value="${esc(e.id)}">${esc(e.title)}</label>`).join('')}</div>
      <label hidden>Data wybranych wydarzeń<input name="when" maxlength="512" value="${esc(data.date)}" placeholder="Puste pole zachowuje daty scen"></label>
      <small>Tylko wybrane sceny przejdą do historii. Częściowy przebieg możesz zapisać osobno na karcie sceny.</small>`:''}
    <p role="alert" class="error"></p>
    <div class="sc-actions"><button type="button" data-cancel>Wróć</button><button type="submit" class="primary">Zapisz jako rozegraną</button></div>
  </form>`)
  const form=d.querySelector('form'),close=d.querySelector('[data-close]')
  const choices=()=>Array.from(form.querySelectorAll('input:checked'),input=>input.value)
  form.onchange=()=>{if(scenes.length)form.elements.when.closest('label').hidden=!choices().length}
  form.querySelector('[data-cancel]').onclick=()=>d.close()
  d.oncancel=e=>{if(form.inert)e.preventDefault()}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(form.inert)return
    form.inert=close.disabled=true
    try{
      await submit('finish',{events:choices(),date:form.elements.when?.value})
      d.close()
    }catch(error){form.querySelector('[role=alert]').textContent=error.message}
    finally{form.inert=close.disabled=false}
  }
}
