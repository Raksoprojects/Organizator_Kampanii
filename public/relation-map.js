import {categories,esc} from './common.js'
import {relationTypes,validEnd} from './relation-types.js'
import {relationLayout} from './relations-layout.js'

export const W=176,H=78
export const isAvailable=(edge,byId)=>['from','to'].every(side=>validEnd(edge.kind,side,byId.get(edge[side])))
export const peer=(edge,id)=>edge.to===id?edge.from:edge.to

// Stronicujemy karty, żeby np. dług i uraza wobec tej samej osoby pozostały razem.
export function contactPage(focus,edges,byId,page=0,size=6,reveal){
  const direct=edges.filter(e=>e.from===focus||e.to===focus)
  const neighbors=[...new Set(direct.map(e=>peer(e,focus)))]
  const compare=new Intl.Collator('pl',{numeric:true,sensitivity:'base'}).compare
  neighbors.sort((a,b)=>compare(byId.get(a).title,byId.get(b).title)||a.localeCompare(b))
  const total=neighbors.length,selected=neighbors.indexOf(reveal)
  if(selected!==-1)page=Math.floor(selected/size)
  page=Math.max(0,Math.min(page,Math.ceil(total/size)-1))
  const start=page*size,end=Math.min(start+size,total)
  const ids=[focus,...neighbors.slice(start,end)]
  return {ids,edges:direct.filter(e=>ids.includes(peer(e,focus))),page,total,start,end}
}

// Zaczynamy od najbliższych, aby nawet w rozległej sieci było widać otoczenie wybranej karty.
export function neighborhood(focus,edges,depth=Infinity,limit=50){
  const adjacent=new Map()
  for(const edge of edges)for(const id of [edge.from,edge.to]){
    if(!adjacent.has(id))adjacent.set(id,[])
    adjacent.get(id).push(peer(edge,id))
  }
  const ids=new Map([[focus,0]])
  let clipped=false
  for(const [id,n] of ids){
    if(n>=depth)break
    for(const key of adjacent.get(id)??[]){
      if(ids.has(key))continue
      if(ids.size>=limit){clipped=true;break}
      ids.set(key,n+1)
    }
  }
  return {ids:[...ids.keys()],edges:edges.filter(e=>ids.has(e.from)&&ids.has(e.to)),clipped}
}
export function badge(entry){
  const file=entry.images?.[0]?.file
  const initials=entry.title.trim().split(/\s+/).slice(0,2).map(p=>Array.from(p)[0]).join('').toUpperCase()
  const portrait=/^[a-f0-9]{64}\.(?:png|jpg|webp|gif)$/.test(file)
  return `<span aria-hidden="true" class="rel-badge ${esc(entry.kind)}">${portrait?`<img draggable="false" alt="" src="/api/image?file=${file}">`:esc(initials)}</span>`
}
const node=(e,current,x,y)=>`<button class="rel-node" data-node="${esc(e.id)}" style="left:${x}px;top:${y}px" aria-pressed="${e.id===current}" title="${esc(e.title)}">
  ${badge(e)}<span><small>${categories[e.kind][2]}</small><b>${esc(e.title)}</b></span></button>`

function wire(edge,points,byId,offset){
  const type=relationTypes[edge.kind]
  const a=points.get(edge.from),b=points.get(edge.to)
  const radial=type.mode==='diplomacy'||type.mode==='contacts'
  const shift=radial?0:offset/3
  const x=a.x+W/2+shift,y=a.y+H/2+shift,u=b.x+W/2+shift,v=b.y+H/2+shift
  const dx=u-x,dy=v-y
  let d
  if(radial){
    const sign=(dx<0||(!dx&&dy<0))?-1:1
    const scale=offset*sign/(Math.hypot(dx,dy)||1)
    d=`M${x},${y} Q${(x+u)/2-dy*scale},${(y+v)/2+dx*scale} ${u},${v}`
  }else if(type.symmetric||!dy){
    if(dy||Math.abs(dx)<W*1.65)d=`M${x},${y} L${u},${v}`
    else{
      const lane=a.y+(edge.kind==='partner'?-17:H+17)
      d=`M${x},${y} V${lane} H${u} V${v}`
    }
  }else{
    const mid=(y+v)/2+(edge.kind==='adopt'||edge.kind==='member'?6:0)
    d=`M${x},${y} V${mid} H${u} V${v}`
  }
  const label=esc(`${byId.get(edge.from).title} · ${type.title} · ${byId.get(edge.to).title}`)
  return `<g data-edge="${esc(edge.id)}" stroke="${type.color}"><title>${label}</title><path d="${d}" stroke-width="15" stroke="transparent"/><path d="${d}" stroke-dasharray="${type.dash||'none'}"/></g>`
}

export function diagram(mode,focus,graph,byId,narrow=false){
  const nodes=relationLayout(mode,focus,graph.edges,byId)
  if(!nodes.length)nodes.push({id:focus,x:0,y:0})
  if(narrow&&mode==='contacts'&&nodes.length<=5){
    // Na wąskim ekranie dwie kolumny kontaktów wokół wybranej karty.
    const peers=nodes.filter(n=>n.id!==focus)
    const center=nodes.find(n=>n.id===focus)
    center.x=104
    center.y=peers.length===1?0:147
    const slots=[[],[[104,205]],[[104,0],[104,294]],[[104,0],[0,294],[208,294]],[[0,0],[208,0],[0,294],[208,294]]]
    peers.forEach((p,i)=>{[p.x,p.y]=slots[peers.length][i]})
  }else if(narrow&&mode==='diplomacy'&&nodes.length<=4){
    // Na telefonie wykorzystaj wysokość zamiast pomniejszać podpisy frakcji.
    const slots=[,,[[0,0],[0,205]],[[104,0],[208,182],[0,182]],[[104,0],[208,137],[104,274],[0,137]]]
    if(slots[nodes.length])nodes.forEach((p,i)=>{[p.x,p.y]=slots[nodes.length][i]})
  }
  const minX=Math.min(...nodes.map(n=>n.x)),minY=Math.min(...nodes.map(n=>n.y))
  const points=new Map(nodes.map(n=>[n.id,{x:n.x-minX+18,y:n.y-minY+24}]))
  const width=Math.max(...nodes.map(n=>n.x))-minX+W+36,height=Math.max(...nodes.map(n=>n.y))-minY+H+48
  const pairs=new Map()
  const wires=graph.edges.map(e=>{
    const key=JSON.stringify([e.from,e.to].sort())
    const i=pairs.get(key)||0
    pairs.set(key,i+1)
    return wire(e,points,byId,Math.ceil(i/2)*(i%2?56:-56))
  })
  const html=`<svg class="rel-lines" width="${width}" height="${height}" aria-hidden="true">${wires.join('')}</svg>`+
    [...points].map(([id,{x,y}])=>node(byId.get(id),focus,x,y)).join('')
  return {html,width,height,points}
}

export function legend(mode,edges){
  return Object.values(relationTypes).filter(t=>t.mode===mode&&(mode!=='contacts'||edges.some(e=>relationTypes[e.kind]===t))).map(t=>
    `<span><i style="border-color:${t.color};border-style:${t.dash?'dashed':'solid'}"></i>${t.title}</span>`).join('')
}
