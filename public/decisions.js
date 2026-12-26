import {dialog,esc,icon} from './common.js'

const answerLabel='**Odpowiedź MG**'
const normalize=text=>text.replace(/\r\n?/g,'\n')

// Mapy wierszy parsera pozwalają ominąć przykładowe nagłówki w cytatach i blokach kodu.
function readDocument(text){
  const md=window.markdownit({html:false,linkify:false})
  // Ukryte definicje odnośników wyznaczają granicę odpowiedzi i są wspólne dla całego pliku.
  md.disable('strip_references')
  const rules=md.renderer.rules
  rules.image=(tokens,i)=>esc(tokens[i].content||'Obraz')
  rules.link_open=(tokens,i)=>{
    const href=tokens[i].attrGet('href')||''
    return /^https?:\/\//i.test(href)?`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">`:'<a>'
  }
  rules.table_open=()=>'<div class="decisions-table"><table>'
  rules.table_close=()=>'</table></div>'
  const lines=normalize(text).split('\n'),tokens=md.parse(text,{})
  const first=tokens.findIndex(t=>t.type!=='reference_definition')
  if(tokens[first]?.tag==='h1'&&tokens[first+1].content==='Ustalenia MG')tokens.splice(first,3)
  const headings=[]
  let question,number=0
  for(const [i,token] of tokens.entries()){
    if(token.level!==0)continue
    if(token.type==='heading_open'){
      const start=token.map[0],level=Number(token.tag.slice(1)),title=tokens[i+1].content
      if(question)question.end=start
      question=null
      const h={start,level,title,index:headings.length}
      const match=level===3&&title.match(/^P(\d{1,8})\s*·/i)
      if(match){
        h.code='P'+match[1]
        number=Math.max(number,Number(match[1]))
        h.end=lines.length
        question=h
      }
      token.attrSet('data-section',String(h.index))
      token.attrSet('tabindex','-1')
      headings.push(h)
    }else if(question&&token.type==='paragraph_open'&&!question.from){
      for(let n=token.map[0];n<token.map[1];n++){
        if(lines[n].trim()!==answerLabel)continue
        question.from=n+1
        if(token.map[1]-token.map[0]===1)token.attrSet('data-prompt',String(question.index))
        break
      }
    }else if(question?.from&&(token.type==='hr'||token.type==='reference_definition')){
      question.end=token.map[0]
      question=null
    }
  }
  const questions=headings.filter(h=>h.code)
  for(const q of questions){
    q.answer=lines.slice(q.from??q.end,q.end).join('\n').replace(/^\n+|\n+$/g,'')
  }
  function respond(q,value){
    const before=lines.slice(0,q.from??q.end).join('\n')+(q.from?'':'\n\n'+answerLabel)
    return before+'\n\n'+value+'\n\n'+lines.slice(q.end).join('\n')
  }
  function add(isQuestion,title,body){
    const name=isQuestion?'Pytania':'Ustalenia'
    const section=headings.find(h=>h.level===2&&h.title===name)
    const end=section&&headings.find(h=>h.start>section.start&&h.level<=2)
    const at=end?.start??lines.length
    const before=lines.slice(0,at).join('\n')||'# Ustalenia MG'
    const prefix=isQuestion?'P'+String(number+1).padStart(2,'0')+' · ':''
    const block='### '+prefix+title+(body?'\n\n'+body:'')+(isQuestion?'\n\n'+answerLabel:'')
    return before+(before.endsWith('\n\n')?'':before.endsWith('\n')?'\n':'\n\n')+
      (section?'':'## '+name+'\n\n')+block+'\n\n'+lines.slice(at).join('\n')
  }
  return {html:md.renderer.render(tokens,md.options,{}),headings,questions,respond,add}
}

function openEditor(mode,doc,state,question,commit,getLatest){
  const full=mode==='edit',ask=mode==='question',add=ask||mode==='note'
  const title=full?'Edytuj ustalenia MG':ask?'Dodaj pytanie':add?'Dodaj ustalenie':'Odpowiedź MG'
  const initial=full?normalize(state.text):question?.answer||''
  const d=dialog(title,`<form class="stack" autocomplete="off">
    ${question?`<p class="decisions-topic">${esc(question.label)}</p>`:''}
    <p class="error" role="alert"></p>
    <div class="decisions-fields">
      <div class="stack">
        ${add?`<label>${ask?'Pytanie':'Tytuł'}<input name="title" required maxlength="350" autofocus></label>`:''}
        <label><span data-label>${full?'Cały dokument · Markdown':ask?'Kontekst (opcjonalnie)':add?'Treść ustalenia':'Twoja odpowiedź'}</span>
          <textarea name="text" rows="7" ${add?'':'autofocus'}></textarea></label>
      </div>
      <label hidden>Nowsza wersja · tu przenieś zmiany<textarea data-latest></textarea></label>
    </div>
    <div class="row end"><button type="button" data-cancel>Anuluj</button>
      <button type="submit" class="primary" title="Zapisz (Ctrl+S)">${icon('check')} Zapisz</button></div>
  </form>`)
  d.classList.add('decisions-dialog')
  if(full)d.classList.add('decisions-full')
  const form=d.querySelector('form'),{text,title:subject}=form.elements
  const error=form.querySelector('[role=alert]'),latest=form.querySelector('[data-latest]')
  const close=d.querySelector('[data-close]')
  let busy=false,other
  text.value=initial
  ;(subject||text).focus()
  const dirty=()=>!!other||text.value!==initial||!!subject?.value
  const warn=event=>{if(d.open&&dirty())event.preventDefault()}
  window.addEventListener('beforeunload',warn)
  d.addEventListener('close',()=>window.removeEventListener('beforeunload',warn))
  function cancel(){
    if(busy)return
    if(!dirty())return d.close()
    const check=dialog('Odrzucić zmiany?',`<p>Masz niezapisane zmiany w ustaleniach MG.</p>
      <div class="row end"><button data-back>Wróć do edycji</button><button class="danger" data-discard>Odrzuć</button></div>`)
    check.querySelector('[data-back]').onclick=()=>check.close()
    check.querySelector('[data-discard]').onclick=()=>{check.close();d.close()}
  }
  close.onclick=form.querySelector('[data-cancel]').onclick=cancel
  d.oncancel=ev=>{ev.preventDefault();cancel()}
  d.onkeydown=ev=>{
    if(ev.isComposing||!(ev.ctrlKey||ev.metaKey)||ev.key.toLowerCase()!=='s')return
    ev.preventDefault()
    if(!busy&&!ev.repeat)form.requestSubmit()
  }
  form.onsubmit=async ev=>{
    ev.preventDefault()
    if(busy)return
    if(other&&latest.value===normalize(other.text)){
      error.textContent='Przenieś swoje zmiany do nowszej wersji przed zapisem.'
      return latest.focus()
    }
    if(!other&&add&&!subject.value.trim()){
      error.textContent=ask?'Wpisz pytanie.':'Wpisz tytuł ustalenia.'
      return subject.focus()
    }
    const next=other?latest.value:full?text.value:question?doc.respond(question,text.value):
      doc.add(ask,subject.value.trim(),text.value)
    busy=form.inert=close.disabled=true
    error.textContent=''
    try{
      const base=other||state
      await commit(base.rev,base.text.includes('\r\n')?next.replaceAll('\n','\r\n'):next)
      d.close()
    }catch(err){
      if(err.status!==409){error.textContent=err.message;return}
      error.textContent='Ustalenia zmieniły się w innym miejscu. Twój szkic jest zachowany.'
      try{
        const fresh=await getLatest()
        if(other){
          text.value=next
          if(subject)subject.parentElement.hidden=true
        }
        other=fresh
        text.readOnly=true
        if(subject)subject.readOnly=true
        form.querySelector('[data-label]').textContent='Twój szkic · do skopiowania'
        latest.value=normalize(fresh.text)
        latest.parentElement.hidden=false
        d.classList.add('decisions-merge')
        error.textContent+=' Porównaj obie wersje i przenieś zmiany do nowszej.'
      }catch(loadError){
        error.textContent+=' Nie udało się pobrać nowszej wersji. Spróbuj ponownie. '+loadError.message
      }
    }finally{busy=form.inert=close.disabled=false}
  }
}

export function showDecisions(el,ctx){
  const {scope,api}=ctx
  const get=()=>api('/api/decisions?scope='+encodeURIComponent(scope))
  const active=()=>!stopped&&ctx.active()
  const busy=()=>saving||!!document.querySelector('dialog[open]')
  let state,stopped=false,saving=false,serial=0
  function render(next){
    if(!active())return
    const doc=readDocument(next.text),{questions,headings}=doc
    state=next
    const answered=questions.filter(q=>q.answer.trim()).length
    const expanded=el.querySelector('.decisions-outline')?.open??window.innerWidth>760
    el.innerHTML=`<section class="decisions">
      <header class="view-head"><div><div class="eyebrow">${icon('lock-keyhole')} Tylko MG · ${esc(ctx.title)}</div>
        <h1>Ustalenia MG</h1></div>
        <div class="decisions-actions">
          <button data-decision="edit">${icon('pencil')} Edytuj Markdown</button>
          <button data-decision="question">${icon('message-circle-question-mark')} Dodaj pytanie</button>
          <button data-decision="note" class="primary">${icon('plus')} Dodaj ustalenie</button>
        </div></header>
      <div class="decisions-layout">
        ${headings.length?`<details class="decisions-outline panel" ${expanded?'open':''}>
          <summary>Spis treści${questions.length?`<small>Odpowiedzi · ${answered}/${questions.length}</small>`:''}</summary>
          <nav aria-label="Spis treści"></nav></details>`:''}
        <article class="decisions-doc panel">${doc.html||`<div class="decisions-empty">
          ${icon('notebook-pen')}<h2>Od czego zacząć?</h2>
          <p>Dodaj pytanie na kolejną sesję lub zapisz ustalenie, do którego chcesz wrócić. Ten dokument widzi tylko MG.</p></div>`}</article>
      </div></section>`
    const sections=el.querySelectorAll('[data-section]')
    const prompts=new Map(Array.from(el.querySelectorAll('[data-prompt]'),p=>[Number(p.dataset.prompt),p]))
    if(headings.length)el.querySelector('.decisions-outline nav').innerHTML=headings.map(h=>{
      const heading=sections[h.index]
      h.label=heading.textContent||'Bez tytułu'
      const answered=h.answer?.trim()
      if(h.code){
        const prompt=prompts.get(h.index)
        const label=answered?'Edytuj odpowiedź':'Odpowiedz'
        const button=`<button data-answer="${h.code}" data-index="${h.index}" title="${label} · ${esc(h.label)}">
          ${icon(answered?'pencil':'reply')}${label}</button>`
        if(prompt)prompt.insertAdjacentHTML('beforeend',button)
        else heading.insertAdjacentHTML('afterend',button)
      }
      return `<button data-jump="${h.index}" class="decisions-h${h.level}">
        ${h.code?`<span title="${answered?'Z odpowiedzią':'Bez odpowiedzi'}">${icon(answered?'circle-check':'circle')}</span>`:''}
        ${esc(h.label)}</button>`
    }).join('')
    window.lucide.createIcons({root:el})
    el.onclick=ev=>{
      const b=ev.target.closest('button')
      if(!b||busy()||!active())return
      const {decision,answer,index,jump}=b.dataset
      if(jump!==undefined){
        if(window.innerWidth<=760)el.querySelector('.decisions-outline').open=false
        sections[jump].focus({preventScroll:true})
        return sections[jump].scrollIntoView?.({block:'start'})
      }
      if(!decision&&!answer)return
      serial++
      openEditor(decision,doc,state,headings[index],commit,async()=>{
        const next=await get()
        render(next)
        return next
      })
    }
  }
  async function commit(rev,text){
    if(!active())throw Error('Widok ustaleń jest już zamknięty.')
    saving=true
    try{
      const next=await api('/api/decisions',{scope,rev,text})
      render(next)
      if(active())ctx.toast('Zapisano ustalenia MG.')
    }finally{saving=false}
  }
  async function check(){
    if(!active()||(state&&busy()))return
    const token=++serial,next=await get()
    if(token===serial&&next.rev!==state?.rev&&(!state||!busy()))render(next)
  }
  el.innerHTML='<p class="muted">Wczytuję ustalenia MG…</p>'
  check().catch(err=>{
    if(active()&&!state)el.innerHTML=`<p class="error">${esc(err.message)}</p><button data-view="decisions">Spróbuj ponownie</button>`
  })
  return {busy,check,dirty:()=>false,stop(){stopped=true;serial++},
    refresh(next){
      Object.assign(ctx,next)
      if(state&&!busy())render(state)
    }}
}
