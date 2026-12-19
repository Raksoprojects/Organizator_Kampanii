import { wikiTargets, fold } from './links.js'
import { confirmed } from './dates.js'

// Odnośnik daje punkt zaczepienia dla MG. Nie rozstrzyga, kto był świadkiem.
export function seenSection(body) {
  let recording=false, fence='', hiddenQuote=false
  const lines=[]
  for(const line of body.split(/\r?\n/)){
    const marker=line.match(/^\s*(`{3,}|~{3,})/)?.[1]
    if(fence){
      if(marker?.startsWith(fence))fence=''
      continue
    }
    if(marker){fence=marker;continue}
    if(/^#{1,2}\s/.test(line)){
      recording=/^##\s+(?:🎲\s*)?(?:na sesji\s*[-–—]\s*)?co gracze widzieli\s*$/i.test(line)
      hiddenQuote=false
      continue
    }
    if(!recording)continue
    if(/^#{3,6}\s+.*(?:sekret|🔒|\bMG\b)/i.test(line))recording=false
    if(!/^\s*>/.test(line))hiddenQuote=false
    if(/^\s*(?:>\s*)+\[!(sekret|secret|mg|warning)\]/i.test(line))hiddenQuote=true
    if(recording&&!hiddenQuote)lines.push(line)
  }
  return lines.join('\n')
}

const cache=new WeakMap()
export function evidence(entries,index){
  if(cache.has(index))return cache.get(index)
  const sessions=entries.filter(e=>e.kind==='sesja'&&confirmed(e)&&!e.deleted).sort((a,b)=>a.order-b.order)
  const references=new Map()
  for(const session of sessions){
    const mentioned=new Set()
    for(const target of wikiTargets(seenSection(session.body||''))){
      const to=index.resolve(target,session.id)
      if(to)mentioned.add(to.id)
    }
    for(const to of index.links.get(session.id)||[]){
      if(!references.has(to))references.set(to,{seen:[],other:[]})
      references.get(to)[mentioned.has(to)?'seen':'other'].push(session)
    }
  }
  const sources=id=>references.get(id)||{seen:[],other:[]}
  const result={sessions,sources}
  cache.set(index,result)
  return result
}

export function evidenceLabel(entry){
  if(entry.seen.length)return 'Wzmianka w relacji z gry'
  if(entry.other.length)return 'Tylko inne sekcje lub powiązania'
  return 'Brak linku z rozegranej sesji'
}
export function sessionLinks(list,esc){
  return list.map(s=>`<button data-card="${esc(s.id)}" title="${esc(s.title)}">${s.order?'Sesja '+esc(s.order):esc(s.title)}</button>`).join('')
}
const filters=new Map()
export function showEvidence(el,ctx){
  const {entries,scope,index,esc,icon}=ctx
  const {sessions,sources}=evidence(entries,index)
  const bn=entries.filter(e=>e.kind==='bn')
  const seen=bn.filter(e=>sources(e.id).seen.length)
  const other=bn.filter(e=>!sources(e.id).seen.length&&sources(e.id).other.length)
  const reports=entries.filter(e=>e.meta?.przeglad_mg).sort((a,b)=>a.meta.przeglad_mg-b.meta.przeglad_mg)
  const state=filters.get(scope)||{q:'',filter:'all'}
  filters.set(scope,state)
  el.innerHTML=`<div class="stack evidence">
    <div class="eyebrow"><span class="diamond"></span> Tylko MG</div>
    <h1>Przegląd MG</h1>
    ${reports.length?`<section class="panel mg-reports">${reports.map((e,i)=>`<button data-card="${esc(e.id)}" class="${i?'':'primary'}">${icon(i?'file-text':'book-open')}${esc(e.title)}</button>`).join('')}</section>`:''}
    <section class="stack"><h2>Postacie w relacjach z gry</h2>
      <p class="muted">Liczba rozegranych sesji – ${sessions.length}. Sprawdź, gdzie pojawia się link do postaci. Wzmianka może oznaczać plotkę lub czyjąś nieobecność. Wiedzę graczy i spotkania potwierdzasz osobno na karcie.</p>
      <div class="mg-filters"><input type="search" aria-label="Szukaj postaci" placeholder="Imię lub przydomek…">
      <select aria-label="Źródło wzmianki">
        <option value="all">Wszystkie postacie (${bn.length})</option>
        <option value="seen">„Co gracze widzieli” (${seen.length})</option>
        <option value="other">Tylko inne odnośniki z sesji (${other.length})</option>
        <option value="none">Bez linku z sesji (${bn.length-seen.length-other.length})</option>
        <option value="known">Z wpisaną wiedzą graczy (${bn.filter(e=>e.known?.trim()).length})</option>
      </select></div>
      <div class="panel mg-results"></div><button data-more>Pokaż kolejne</button>
    </section>
  </div>`
  const q=el.querySelector('input'),filter=el.querySelector('select'),more=el.querySelector('[data-more]')
  q.value=state.q
  filter.value=state.filter
  function render(){
    state.q=q.value
    state.filter=filter.value
    const terms=fold(q.value.trim()).split(/\s+/)
    const result=bn.filter(e=>{
      const {seen,other}=sources(e.id)
      const group=seen.length?'seen':other.length?'other':'none'
      if(filter.value==='known'?!e.known?.trim():filter.value!=='all'&&filter.value!==group)return false
      const names=fold([e.title,...(e.aliases||[])].join(' '))
      return terms.every(t=>names.includes(t))
    })
    el.querySelector('.mg-results').innerHTML=result.slice(0,state.limit||40).map(e=>{
      const refs=sources(e.id)
      return `<div class="mg-line"><button class="bare" data-card="${esc(e.id)}"><strong>${esc(e.title)}</strong><small>${evidenceLabel(refs)}${e.known?.trim()?' · zapisana wiedza graczy':''}</small></button>
        <div class="mg-sessions">${sessionLinks(refs.seen.length?refs.seen:refs.other,esc)}</div></div>`
    }).join('')||'<p class="empty">Brak pasujących postaci.</p>'
    more.hidden=result.length<=(state.limit||40)
  }
  more.onclick=()=>{state.limit=(state.limit||40)+40;render()}
  q.oninput=filter.onchange=()=>{state.limit=40;render()}
  render()
}
