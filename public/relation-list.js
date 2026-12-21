import {dialog,esc,icon,categories} from './common.js'
import {fold} from './links.js'
import {modes,relationTypes,otherRole,isPerson} from './relation-types.js'
import {peer,isAvailable,badge} from './relation-map.js'

export const compatible=(mode,entry)=>mode!=='family'&&entry?.kind==='frakcja'||mode!=='diplomacy'&&isPerson(entry)
const originLabel={local:'Kampania',world:'Świat',override:'Zmieniono w kampanii'}
const item=(attr,id,symbol,label)=>`<button class="bare" ${attr}="${esc(id)}" aria-label="${label}" title="${label}">${icon(symbol)}</button>`
const inherited=(edge,ctx)=>ctx.scope!=='world'&&edge.origin!=='local'

export function edgeRow(ctx,edge,focus,hidden=false){
  const byId=ctx.index.byId,other=peer(edge,focus)
  const type=relationTypes[edge.kind]
  const available=isAvailable(edge,byId)
  const title=id=>esc(byId.get(id)?.title||ctx.trash.find(e=>e.id===id)?.title||'Brak karty')
  const label=focus?title(other):title(edge.from)+(type.symmetric?' ↔ ':' → ')+title(edge.to)
  const hide=inherited(edge,ctx)
  return `<article class="rel-row" style="--wire:${type.color}">
    <div><button class="bare rel-peer" ${available&&!hidden?`data-focus="${esc(focus?other:edge.from)}" data-kind="${edge.kind}"`:'disabled'}>
      <small>${focus?otherRole(edge,focus):type.title}${!available?' · sprawdź karty':hidden?' · ukryta':edge.origin!=='local'?` · ${originLabel[edge.origin]}`:''}</small>
      <span>${label}</span></button>
    ${!hidden?item('data-change',edge.id,'pencil','Edytuj relację'):''}
    ${hidden||edge.origin==='override'?item('data-revert',edge.id,'rotate-ccw','Przywróć wersję świata'):''}
    ${hidden?'':item('data-cut',edge.id,hide?'eye-off':'trash-2',hide?'Ukryj w kampanii':'Usuń relację')}</div>
    ${edge.note?`<details><summary>${icon('lock-keyhole')} Notatka MG</summary><p>${esc(edge.note)}</p></details>`:''}
  </article>`
}

export function inspect(ctx,entry,mode,edges){
  const linked=edges.filter(e=>e.from===entry.id||e.to===entry.id)
  const sections=[mode,...Object.keys(modes).filter(k=>k!==mode)]
  return `<header>${badge(entry)}<div><small>${categories[entry.kind][2]}${entry.status?' · '+esc(entry.status):''}</small>
    <h2>${esc(entry.title)}</h2></div></header>
    <div class="rel-card-actions"><button data-rel="peek">${icon('eye')} Podgląd</button><button data-card="${esc(entry.id)}">Otwórz kartę ${icon('arrow-up-right')}</button></div>
    ${sections.filter(k=>compatible(k,entry)).map(k=>{
      const group=linked.filter(e=>relationTypes[e.kind].mode===k)
      if(!group.length&&k!==mode)return ''
      return `<section><button class="bare rel-section" data-mode="${k}">${icon(modes[k].icon)} ${modes[k].label} · ${group.length}${k===mode?'':icon('arrow-up-right')}</button>
      ${group.map(edge=>edgeRow(ctx,edge,entry.id)).join('')||'<p class="muted">Ta karta nie ma jeszcze relacji w tym widoku.</p>'}</section>`
    }).join('')}
    <button class="rel-link-more" data-rel="add">${icon('plus')} Dodaj relację</button>`
}

function searchable(entry){return fold([entry.title,entry.aliases,entry.path].join(' '))}
function listDialog(title,placeholder,items,markup,choose){
  const d=dialog(title,`<input type="search" aria-label="${placeholder}" placeholder="${placeholder}…" autofocus><div class="rel-results"></div>`)
  d.classList.add('rel-list')
  const search=d.querySelector('input'),out=d.querySelector('.rel-results')
  let limit=60
  const draw=()=>{
    const query=fold(search.value.trim())
    const matches=items.filter(i=>i.text.includes(query))
    out.innerHTML=matches.slice(0,limit).map(markup).join('')||'<p class="muted">Brak wyników.</p>'
    if(matches.length>limit)out.insertAdjacentHTML('beforeend',`<button data-more>Pokaż kolejne · pozostało ${matches.length-limit}</button>`)
    window.lucide.createIcons({root:out})
  }
  search.oninput=()=>{limit=60;draw();out.scrollTop=0}
  out.onclick=ev=>{
    const button=ev.target.closest('button')
    if(!button)return
    if(button.hasAttribute('data-more')){limit+=60;draw();return}
    d.close()
    choose(button.dataset)
  }
  search.onkeydown=ev=>{if(ev.key==='Enter')out.querySelector('button:not(:disabled)')?.click()}
  draw()
  search.focus()
}

export function chooseFocus(ctx,mode,edges,choose){
  const counts=new Map()
  for(const e of edges)for(const id of [e.from,e.to])counts.set(id,(counts.get(id)||0)+1)
  const items=ctx.entries.filter(e=>compatible(mode,e)).map(e=>({e,text:searchable(e),n:counts.get(e.id)||0})).sort((a,b)=>b.n-a.n)
  listDialog('Wybierz kartę','Szukaj po nazwie lub aliasie',items,({e,n})=>
    `<button data-focus="${esc(e.id)}">${badge(e)}<span>${esc(e.title)}<small>${esc(e.path||categories[e.kind][2])}</small></span><small>Relacje · ${n}</small></button>`,choose)
}

export function register(ctx,state,choose){
  const entries=new Map([...ctx.trash,...ctx.entries].map(e=>[e.id,e]))
  const items=[...state.hidden,...state.edges].map(e=>{
    const hidden=state.hidden.includes(e)
    const text=fold([relationTypes[e.kind].title,e.note,hidden?'ukryta':originLabel[e.origin],
      ...[e.from,e.to].map(id=>entries.has(id)?searchable(entries.get(id)):'')].join(' '))
    return {e,text,hidden}
  })
  listDialog('Rejestr relacji · '+items.length,'Szukaj kart, relacji i notatek MG',items,({e,hidden})=>edgeRow(ctx,e,null,hidden),choose)
}
