import {esc,icon,dialog,confirmAction} from './common.js'
import {festivals} from './dates.js'
import {fold} from './links.js'
import {fromDay,toDay,formatDay,calendarDateLabel,moon,monthNames,oldMonthNames,monthLength,weekdays,weekdayNames,festivalNames,validDay,hasFeast,MIN_DAY,MAX_DAY} from './calendar-ki.js'
import {groups,calendarIndex} from './calendar-model.js'
import {calendarSession} from './calendar-session.js'
import {occurrences,upcoming} from './calendar-reminders.js'
import {datePicker} from './calendar-picker.js'
import {reminderForm} from './calendar-form.js'
import {previewCard} from './screen-card.js'
import {attachCards,isMaterial} from './screen-plan.js'
import {attachBoard} from './board-attach.js'

const btn=(key,symbol,title,style='',short=false,disabled=false)=>`<button data-ki="${key}" class="${style}" aria-label="${title}" title="${title}" ${disabled?'disabled':''}>${icon(symbol)}${short?'':`<span>${title}</span>`}</button>`
const paint=el=>window.lucide.createIcons({root:el})
const caption=(rem)=>rem.repeat==='once'?'Jednorazowo':rem.repeat==='yearly'?'Co roku':rem.interval===1?'Codziennie':'Co '+rem.interval+' dni'
const feastLabels=['Nowy Rok','Równonoc wiosenna','Przesilenie letnie','Święto między miesiącami','Równonoc jesienna','Przesilenie zimowe']
const dayName=date=>date.day?weekdayNames[date.weekday]:feastLabels[date.festival]
const oldName=date=>date.day?weekdays[date.weekday]:festivals[date.festival].name
const weekdayTitle=date=>dayName(date)+' ('+oldName(date)+')'
const shortLabels=['Pr','Pob','Ta','Wy','Pod','Kr','Poc','Św']
const titles={fact:'Fakt',plan:'Propozycja',session:'Sesja',reminder:'Przypomnienie'}

function lunar(n){
  const m=moon(n),r=10,x=Math.abs(Math.cos(m.cycle*Math.PI*2/25)*r).toFixed(2)
  const side=m.cycle<13?0:1,flip=m.cycle>6&&m.cycle<19?1-side:side
  return `<svg class="ki-moon" viewBox="0 0 24 24" role="img" aria-label="Mannslieb · ${m.label}">
    <circle cx="12" cy="12" r="10" stroke="#718195" fill="#222f3e" stroke-width=".8"/>
    <path d="M12 2 A10 10 0 0 ${side} 12 22 A${x} 10 0 0 ${flip} 12 2Z" fill="#f3d9ac"/></svg>`
}

function rowTitle(row){
  return row.reminder?.title??row.entry.title
}
function rowLabel(row){
  if(row.reminder)return caption(row.reminder)
  const {entry,group,estimated,happened}=row
  const date=calendarDateLabel(entry.date)
  return [group==='session'?(happened?'Rozegrana sesja':'Plan sesji'):titles[group],estimated&&!/^(?:ok\.?|około|~|circa)\s*/i.test(date)?'ok.':null,date].filter(Boolean).join(' · ')
}
function badge(group){
  return `<i class="ki-dot ki-${group}" aria-hidden="true"></i>`
}
function dayItems(index,state,start,end,filters){
  const days=new Map()
  for(let n=start;n<=end;n++)days.set(n,(index.days.get(n)||[]).filter(r=>filters.has(r.group)))
  if(filters.has('reminder'))for(const item of occurrences(state.reminders,start,end)){
    days.get(item.day).push({...item,group:'reminder'})
  }
  return days
}
function dayCell(n,rows,selected,today,shift){
  const date=fromDay(n,shift),special=!date.day
  const types=[...new Set(rows.map(r=>r.group))]
  const label=formatDay(n)+' · '+weekdayTitle(date)
  const title=rows.slice(0,5).map(rowTitle).join(' · ')
  return `<button data-day="${n}" class="ki-cell ${special?'ki-feast':''} ${n===today?'ki-current':''}"
    title="${esc(label+(title?' — '+title:''))}" aria-label="${esc(label)} · Wpisy ${rows.length}" aria-pressed="${n===selected}">
    <span class="ki-number">${special?icon('sparkles')+festivalNames[date.festival]:date.day}
      ${n===today?'<b title="Dzień kampanii"></b>':''}</span>
    ${special?`<span class="ki-special">(${oldName(date)})</span>`:''}
    ${rows.length?`<span class="ki-dots">${types.map(badge).join('')}<small>${rows.length}</small></span>`:''}
    ${lunar(n)}
  </button>`
}

export function showCalendar(el,ctx,id){
  let state,selected=validDay(Number(id))?Number(id):null
  let index=calendarIndex(ctx.entries)
  const filters=new Set(Object.keys(groups))
  const session=calendarSession(ctx,next=>{
    state=next
    selected??=state.today??index.initial
    render()
  })
  const focus=()=>el.querySelector('.ki-focus')
  const go=(n,scroll=false)=>{
    if(!validDay(n))return
    selected=n
    ctx.calendarRoute?.(n)
    render()
    if(scroll&&window.innerWidth<900)focus()?.scrollIntoView?.({block:'start'})
  }
  function monthStep(delta){
    const {year,month,day}=fromDay(selected)
    const m=month+delta
    const target=m<1?12:m>12?1:m
    return toDay(year+(m<1?-1:m>12?1:0),target,Math.min(monthLength(target),day||1))
  }
  function describe(row){
    const {entry,reminder,group}=row
    const label=rowLabel(row)
    if(reminder)return `<button data-reminder="${esc(reminder.id)}" class="ki-line ki-reminder">
        ${icon('bell')}<span><small>${label}</small><strong>${esc(reminder.title)}</strong>
        ${reminder.text?`<span>${esc(reminder.text.slice(0,280))}</span>`:''}</span>${icon('pencil')}</button>`
    return `<div class="ki-line ki-${group}">
      <button data-peek="${esc(entry.id)}">${icon(groups[group][1])}<span>
        <small>${esc(label)}</small><strong>${esc(entry.title)}</strong></span></button>
      <button class="bare" data-axis="${esc(entry.id)}" aria-label="Pokaż na osi czasu" title="Pokaż na osi czasu">${icon('history')}</button></div>`
  }
  function details(rows){
    const date=fromDay(selected,state.shift),m=moon(selected)
    const entries=rows.filter(r=>r.entry).map(r=>r.entry)
    const active=state.today===selected
    return `<aside class="ki-focus panel">
      <div class="ki-phase">
        <div><small>${active?'Dzień kampanii':'Dzień '+date.ordinal+' z 400'}</small>
          <h2>${formatDay(selected)}</h2>
          <p>${dayName(date)} <span class="ki-old">(${oldName(date)})</span></p></div>
        ${lunar(selected)}
      </div>
      <div class="ki-lunar"><span>Mannslieb · ${m.label.toLowerCase()}</span>
        ${m.double?'<span class="ki-green">Pełnia Morrslieba</span>':`<span>Pełnia za ${25-m.cycle} dni</span>`}</div>
      <div class="ki-actions">${btn('back','chevron-left','Dzień wcześniej','',true,selected===MIN_DAY)}
        ${active?btn('advance','fast-forward','Następny dzień','',false,selected===MAX_DAY):btn('set','flag','Ustaw dzień kampanii')}
        ${btn('forward','chevron-right','Dzień później','',true,selected===MAX_DAY)}</div>
      <div class="ki-entry-list">${rows.map(describe).join('')||'<p class="muted">Brak wpisów w tym dniu dla wybranych filtrów.</p>'}</div>
      <div class="ki-add">${btn('event','plus','Zaplanuj wydarzenie','primary')}
        ${btn('remind','bell-plus','Przypomnienie')}</div>
      ${entries.length?`<div class="ki-actions">${btn('board','waypoints','Na tablicę','bare')}
        ${ctx.scope!=='world'&&entries.some(isMaterial)?btn('screen','panels-top-left','Na ekran MG','bare'):''}</div>`:''}
      </aside>`
  }

  function render(){
    const {year,month}=fromDay(selected),first=toDay(year,month,1),has=hasFeast(month)
    const start=first-Number(has),end=toDay(year,month,monthLength(month))
    const offset=fromDay(first,state.shift).weekday
    const days=dayItems(index,state,start,end,filters)
    const cells=Array.from({length:monthLength(month)},(_,i)=>dayCell(first+i,days.get(first+i),selected,state.today,state.shift))
    const counts=new Map(Object.keys(groups).map(k=>[k,new Set()]))
    const events=[]
    for(let n=start;n<=end;n++)for(const r of index.days.get(n)||[]){
      const seen=counts.get(r.group)
      if(!seen.has(r.entry.id)&&filters.has(r.group))events.push({...r,n})
      seen.add(r.entry.id)
    }
    const reminders=occurrences(state.reminders,start,end)
    if(filters.has('reminder'))events.push(...reminders.map(r=>({...r,group:'reminder',n:r.day})))
    events.sort((a,b)=>a.n-b.n)
    const near=upcoming(state.reminders,selected)
    el.innerHTML=`<section class="ki">
      <div class="ki-title"><div><div class="eyebrow">${icon('lock-keyhole')} Kalendarz imperialny</div>
        <h1>${monthNames[month-1]} <small>(${oldMonthNames[month-1]})</small> <span>${year} KI</span></h1></div>
        <div class="ki-nav">${btn('prev','chevron-left','Poprzedni miesiąc','',true,!monthStep(-1))}
          ${btn('pick','calendar-days','Wybierz dzień')}
          ${btn('next','chevron-right','Następny miesiąc','',true,!monthStep(1))}
          ${btn('manage','bell','Przypomnienia MG','',true)}
          ${btn('settings','settings-2','Ustawienia kalendarza','',true)}</div>
      </div>
      <div class="ki-place">
        <button data-ki="today" class="bare">${icon('flag')} ${state.today?'Dzień kampanii':index.anchor?'Ostatni zapis':'Początek widoku'} · ${formatDay(state.today??index.initial)}</button>
        ${btn('unplaced','calendar-x','Bez dnia · '+index.unplaced.length,'bare')}
      </div>
      <div class="ki-columns"><section class="ki-main">
        <div class="ki-sheet panel">
          <div class="ki-filters">${Object.entries(groups).map(([k,[name]])=>
            `<button data-filter="${k}" aria-pressed="${filters.has(k)}">${badge(k)}${name} <small>${k==='reminder'?reminders.length:counts.get(k).size}</small></button>`).join('')}</div>
          ${has?dayCell(start,days.get(start),selected,state.today,state.shift):''}
          <div class="ki-grid">
          ${weekdayNames.map((s,i)=>`<span class="ki-week" title="${s} (${weekdays[i]})"><span>${s}<small>${weekdays[i]}</small></span><b aria-label="${s} (${weekdays[i]})">${shortLabels[i]}</b></span>`).join('')}
          ${'<span class="ki-gap"></span>'.repeat(offset)}${cells.join('')}${'<span class="ki-gap"></span>'.repeat((8-(offset+cells.length)%8)%8)}
          </div>
        </div>
        <div class="ki-agenda panel"><h2>W tym miesiącu</h2>
          ${events.slice(0,120).map(r=>`<button data-jump-day="${r.n}">
            <time>${fromDay(r.n).day||'✦'}</time>${badge(r.group)}<span>${esc(rowTitle(r))}</span><small>${r.group==='session'&&!r.happened?'Plan sesji':titles[r.group]}</small></button>`).join('')||'<p class="muted">Brak wpisów dla wybranych filtrów.</p>'}
          ${events.length>120?'<small>Pokazano 120 pozycji. Wybierz dzień, aby zobaczyć komplet.</small>':''}
        </div>
      </section>
      <div class="ki-side">${details(days.get(selected))}
        <section class="ki-upcoming panel" ${filters.has('reminder')?'':'hidden'}><h3>Najbliższe terminy</h3>
        ${near.map(r=>`<button data-jump-day="${r.day}"><span>${esc(r.reminder.title)}</span><small>${r.day===selected?'w tym dniu':r.day===selected+1?'jutro':'za '+(r.day-selected)+' dni'}</small></button>`).join('')||'<p class="muted">Brak terminów od wybranego dnia.</p>'}
        </section>
      </div></div></section>`
    paint(el)
    el.onclick=ev=>{
      const b=ev.target.closest('button')
      if(!b||session.busy())return
      const {ki,day,filter,reminder,peek,axis,jumpDay}=b.dataset
      if(day||jumpDay)return go(Number(day||jumpDay),true)
      if(filter){
        if(filters.has(filter))filters.delete(filter)
        else filters.add(filter)
        return render()
      }
      if(peek)return previewCard(peek,ctx)
      if(axis)return ctx.go('timeline',axis)
      if(reminder)return editReminder(reminder)
      const entries=days.get(selected).filter(r=>r.entry).map(r=>r.entry)
      switch(ki){
        case 'pick':return datePicker(selected,n=>go(n))
        case 'next':return go(monthStep(1))
        case 'prev':return go(monthStep(-1))
        case 'back':return go(selected-1)
        case 'forward':return go(selected+1)
        case 'today':return go(state.today??index.initial)
        case 'set':return changeToday(selected)
        case 'advance':return changeToday(selected+1)
        case 'settings':return settings()
        case 'unplaced':return showList(true)
        case 'manage':return showList(false)
        case 'remind':return editReminder()
        case 'board':return attachBoard(ctx,entries)
        case 'screen':return attachCards(ctx,entries.filter(isMaterial))
        case 'event':return ctx.create('wydarzenie',{date:formatDay(selected),status:'planowane',placement:{mode:'date'}})
      }
    }
  }
  function editReminder(id){
    const before=id?state.reminders.find(r=>r.id===id):null
    if(id&&!before)return ctx.toast('Przypomnienie nie jest już dostępne.')
    reminderForm(before||{day:selected},async next=>{
      await session.reminder(before,next)
      if(next){
        filters.add('reminder')
        go(before&&before.day===next.day?selected:next.day)
      }
      ctx.toast(next?'Zapisano przypomnienie MG.':'Usunięto przypomnienie.')
    })
  }
  function changeToday(n){
    const was=state.today
    const upcomingDays=was&&n>was?state.reminders.flatMap(r=>upcoming([r],was+1).filter(x=>x.day<=n)):[]
    const note=upcomingDays.length?' Terminy po drodze · '+upcomingDays.slice(0,4).map(r=>r.reminder.title).join(', ')+(upcomingDays.length>4?'…':''):''
    confirmAction('Ustawić dzień kampanii?',formatDay(n)+' · '+weekdayTitle(fromDay(n,state.shift))+
      '. Statusy wydarzeń i sesji pozostaną bez zmian.'+note,'Ustaw datę',async()=>{
        await session.change('today',was,n)
        go(n)
      })
  }
  function showList(unplaced){
    const d=dialog(unplaced?'Wpisy bez ustalonego dnia':'Przypomnienia MG',`<p class="muted">${unplaced?
      'Zachowano daty opisowe, same lata i wpisy bez daty. Otwórz kartę, aby uzupełnić dzień.':
      'Terminy są prywatne. Edycja powtarzalnego przypomnienia zmienia całą serię.'}</p>
      <input type="search" aria-label="Filtruj listę" placeholder="Szukaj po nazwie lub dacie…" autofocus>
      <div class="ki-results"></div>${unplaced?'':btn('create','bell-plus','Nowe przypomnienie','primary')}`)
    d.classList.add('ki-dialog')
    const results=d.querySelector('.ki-results'),search=d.querySelector('input')
    const rows=unplaced?index.unplaced.map(({entry:e})=>({id:e.id,title:e.title,sub:calendarDateLabel(e.date)||'Bez daty'})):
      [...state.reminders].sort((a,b)=>a.day-b.day).map(r=>({id:r.id,title:r.title,sub:formatDay(r.day)+' · '+caption(r)}))
    search.oninput=()=>{
      const matches=rows.filter(r=>fold(r.title+' '+r.sub).includes(fold(search.value)))
      results.innerHTML=matches.map(r=>`<button data-key="${esc(r.id)}"><span>${esc(r.title)}</span><small>${esc(r.sub)}</small></button>`).join('')||'<p class="muted">Brak wpisów.</p>'
    }
    search.oninput()
    results.onclick=e=>{
      const key=e.target.closest('button')?.dataset.key
      if(!key)return
      d.close()
      if(unplaced)ctx.go('entry',key)
      else editReminder(key)
    }
    if(!unplaced)d.querySelector('[data-ki=create]').onclick=()=>{d.close();editReminder()}
  }

  function settings(){
    const before=state.shift||0
    const base=fromDay(selected).day?selected:selected+1
    const d=dialog('Ustawienia kalendarza',`<form class="stack">
      <p class="muted">Rok ma 400 dni. Sześć świąt pomiędzy miesiącami nie przesuwa tygodnia. Pełnia Mannslieba powtarza się co 25 dni. Zaznaczamy tylko dwie przewidywalne pełnie Morrslieba.</p>
      <label>Dzień tygodnia dla ${formatDay(base)}
      <select name="offset">${Array.from({length:8},(_,i)=>`<option value="${i}" ${before===i?'selected':''}>${weekdayTitle(fromDay(base,i))}${!i?' · standard KI':''}</option>`).join('')}</select></label>
      <p class="muted">Zmiana przesuwa cały tydzień tylko w tym kalendarzu. Nie zmienia dat wpisów.</p>
      <p class="error" role="alert"></p>
      <div class="row end"><button type="submit" class="primary">Zapisz</button></div></form>`)
    const form=d.querySelector('form')
    form.onsubmit=async ev=>{
      ev.preventDefault()
      if(session.busy())return
      try{
        await session.change('shift',before,Number(form.elements.offset.value))
        d.close()
      }catch(error){d.querySelector('[role=alert]').textContent=error.message}
    }
  }
  el.innerHTML='<p class="muted">Wczytuję kalendarz…</p>'
  session.check().catch(error=>{
    if(ctx.active())el.innerHTML=`<p class="error">${esc(error.message)}</p><button data-view="calendar">Spróbuj ponownie</button>`
  })
  return {
    ...session,dirty:()=>false,flush:()=>Promise.resolve(),
    busy:()=>session.busy()||!!document.querySelector('dialog[open]'),
    selected:()=>selected,
    refresh(next){
      Object.assign(ctx,next)
      index=calendarIndex(ctx.entries)
      if(state)render()
    }
  }
}
